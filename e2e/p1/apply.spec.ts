import { uniqueIp } from "../api";
import { getSubmission } from "../db";
import { expect, test } from "../fixtures";
import { chars, HARDEST, hydrated, linkGitHub, PARTS, verifyRepo } from "../flows";

/** A new address per call: only the account limit can refuse. */
const elsewhere = () => ({ headers: { "x-real-ip": uniqueIp() } });
const repo_url = "github.com/o/r";

test("APPLY-006 unsaved content is flagged", async ({ createUser, github }) => {
  const user = await createUser();
  const { page } = user;
  // Fake timers let the 1.5 s autosave delay pass without a sleep.
  await page.clock.install();
  await linkGitHub(page, github);
  await hydrated(page.getByLabel("YOUR PARTS"));
  const repo = await github.repo("verified");
  const saved = page.getByText(/DRAFT SAVED/);

  // 1. A valid answer is saved; extended past 400 it is not.
  await page.getByLabel("YOUR PARTS").fill(PARTS);
  await expect.poll(async () => (await getSubmission(user.id))?.parts).toBe(PARTS);
  await expect(saved).toBeVisible();
  await page.getByLabel("YOUR PARTS").fill(chars(401));
  await page.clock.fastForward(2000);
  await expect(page.getByText("OVER BY 1, NOT SAVED")).toBeVisible();
  await expect.soft(saved, "answer over 400").toHaveCount(0);
  // 2. Reload: what was saved is what comes back.
  await page.reload();
  await expect(page.getByLabel("YOUR PARTS")).toHaveValue(PARTS);

  // The repository field, changed to something that is not a repository.
  await hydrated(page.getByLabel("GITHUB URL"));
  await verifyRepo(page, repo);
  await expect.poll(async () => (await getSubmission(user.id))?.repoName).toBeTruthy();
  await expect(saved).toBeVisible();
  await page.getByLabel("GITHUB URL").fill("abc");
  await page.clock.fastForward(2000);
  await expect.soft(saved, "repository abc").toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel("GITHUB URL")).toHaveValue(/t30-e2e\/verified-/);
});

test("APPLY-024 bad live URL does not block the draft (SB-29)", async ({ createUser }) => {
  for (const url of ["htt", "http://x.com"]) {
    const user = await createUser();
    const { page } = user;
    await page.clock.install();
    await page.goto("/apply");
    await hydrated(page.getByLabel("YOUR PARTS"));
    // Paused, so both fields go into the same autosave however slow the machine is.
    await page.clock.pauseAt(Date.now() + 60_000);
    await page.getByLabel("YOUR PARTS").fill(PARTS);
    await page.getByLabel("LIVE PROJECT URL").fill(url);
    await page.clock.resume();
    await expect.configure({ soft: true }).poll(async () => (await getSubmission(user.id))?.parts, url).toBe(PARTS);
  }
});

test("APPLY-023 cross-origin writes", async ({ createUser }) => {
  const user = await createUser();
  const api = await user.api();
  const answers = { parts: PARTS, hardest_problem: HARDEST };

  for (const origin of ["https://evil.example", null]) {
    const calls = [
      await api.put("/api/apply/draft", { parts: PARTS }, { origin }),
      await api.post("/api/apply/submit", { repo_url, ...answers }, { origin }),
      await api.post("/api/apply/repo-check", { repo_url }, { origin }),
    ];
    for (const call of calls) {
      expect(call.status, String(origin)).toBe(403);
      expect(call.body.error.message).toBe("Cross-origin request rejected");
    }
  }
  expect(await getSubmission(user.id)).toBeNull();
  await api.dispose();
});

test("RATE-004 account limits for apply", async ({ createUser }) => {
  const user = await createUser();
  const api = await user.api();
  const answers = { repo_url, parts: PARTS, hardest_problem: HARDEST };
  const cases = [
    { name: "draft", sends: 11, send: () => api.put("/api/apply/draft", { parts: PARTS }, elsewhere()) },
    { name: "repo check", sends: 6, send: () => api.post("/api/apply/repo-check", { repo_url }, elsewhere()) },
    { name: "submit", sends: 4, send: () => api.post("/api/apply/submit", answers, elsewhere()) },
  ];
  for (const { name, sends, send } of cases) {
    const results = [];
    for (let i = 0; i < sends; i++) results.push(await send());
    const last = results.at(-1)!;
    // The last one is refused although every request came from a new address.
    expect(results.slice(0, -1).map((r) => r.status), name).not.toContain(429);
    expect(last.status, name).toBe(429);
    expect(last.body.error.code, name).toBe("rate_limited");
    expect.soft(last.headers["retry-after"], `${name}: Retry-After`).toBeTruthy();
  }
  await api.dispose();
});
