import { uniqueIp } from "../api";
import type { Locator, Page, Response, Route } from "@playwright/test";
import { getProfile, getSubmission } from "../db";
import { expect, test } from "../fixtures";
import {
  chars,
  confirmSubmit,
  fillAnswers,
  HARDEST,
  hydrated,
  linkGitHub,
  openProfileMenu,
  PARTS,
  setRepoOutcome,
  verifyRepo,
} from "../flows";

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

type GitHub = Parameters<typeof linkGitHub>[1] & { repo(outcome: "verified"): Promise<string> };

/** Linked, verified and filled in, with the draft saved: only submitting is left. */
async function readyToSubmit(page: Page, userId: string, github: GitHub) {
  const repo = await github.repo("verified");
  await linkGitHub(page, github);
  await verifyRepo(page, repo);
  await fillAnswers(page);
  await expect.poll(async () => (await getSubmission(userId))?.hardestProblem).toBe(HARDEST);
  await expect(page.getByText(/DRAFT SAVED/)).toBeVisible();
  return repo;
}

const closedNotice = (page: Page) => page.getByText(/Applications are closed\./);

test("APPLY-002 every status can apply", async ({ memberPage, probationaryPage, pendingPage, adminPage }) => {
  const users = { member: memberPage, probationary: probationaryPage, pending: pendingPage, admin: adminPage };
  for (const [status, page] of Object.entries(users)) {
    await page.goto("/apply");
    await expect(page.getByRole("heading", { name: "Submit" }), status).toBeVisible();
    await expect(page.getByLabel("YOUR PARTS"), status).toBeEditable();
    await expect(page.getByLabel("HARDEST PROBLEM YOU SOLVED"), status).toBeEditable();
    await openProfileMenu(page);
    await expect(page.getByRole("link", { name: /^admin/i }), status).toHaveCount(status === "admin" ? 1 : 0);
  }
});

test("APPLY-004 leaving before autosave fires", async ({ createUser }) => {
  // Each calls `now` just before the action that leaves the page.
  const ways: Record<string, (page: Page, now: () => void) => Promise<void>> = {
    "nav tab": async (page, now) => {
      now();
      await page.getByRole("link", { name: "Members", exact: true }).click();
      await expect(page).toHaveURL("/members");
    },
    reload: async (page, now) => {
      now();
      await page.reload();
    },
    "View Credential": async (page, now) => {
      await openProfileMenu(page);
      now();
      await page.getByRole("link", { name: /View Credential/ }).click();
      await expect(page).toHaveURL("/profile");
    },
  };
  for (const [way, leave] of Object.entries(ways)) {
    const user = await createUser();
    const { page } = user;
    await page.goto("/apply");
    const parts = page.getByLabel("YOUR PARTS");
    await hydrated(parts);
    const typed = `${PARTS} Left by ${way}.`;
    await parts.fill(typed);
    const typedAt = Date.now();
    let waited = Infinity;
    await leave(page, () => (waited = Date.now() - typedAt));
    // "Within 1 s": before the 1.5 s autosave delay.
    expect(waited, `${way}: left within 1 s`).toBeLessThan(1000);

    // Return. A reload is already back.
    if (way !== "reload") {
      await expect.poll(async () => (await getSubmission(user.id))?.parts, way).toBe(typed);
      await page.goto("/apply");
    }
    await expect.soft(page.getByLabel("YOUR PARTS"), way).toHaveValue(typed);
  }
});

test("APPLY-025 a stale page does not overwrite newer saved text (SB-30)", async ({ createUser }) => {
  const [a, b, c] = ["A", "B", "C"].map((letter) => `${PARTS} Text ${letter}.`);
  const user = await createUser();
  const { page } = user;
  const api = await user.api();
  const isDraft = (method: string) => (response: Response) =>
    new URL(response.url()).pathname === "/api/apply/draft" && response.request().method() === method;
  const parts = page.getByLabel("YOUR PARTS");

  // a. Text A is stored; the page loads it and finishes its own load of the latest draft.
  expect((await api.put("/api/apply/draft", { parts: a })).status).toBe(200);
  const loaded = page.waitForResponse(isDraft("GET"));
  await page.goto("/apply");
  await loaded;
  await hydrated(parts);
  await expect(parts).toHaveValue(a);

  // b. B is saved from elsewhere: this page is now stale.
  expect((await api.put("/api/apply/draft", { parts: b })).status).toBe(200);

  // c. Typing C is refused, the page takes B, and C is never stored.
  const refused = page.waitForResponse(isDraft("PUT"));
  await parts.fill(c);
  const response = await refused;
  expect(response.status()).toBe(409);
  expect((await response.json()).error.code).toBe("draft_changed");
  await expect(page.getByText("A newer draft was saved elsewhere. It is shown now.")).toBeVisible();
  await expect(parts).toHaveValue(b);
  expect((await getSubmission(user.id))?.parts).toBe(b);
  await expect(page.getByText("NOT SAVED")).toHaveCount(0);
  await api.dispose();
});

test("APPLY-010 no accidental submit", async ({ createUser, github }) => {
  const user = await createUser();
  const { page } = user;
  await readyToSubmit(page, user.id, github);
  let submits = 0;
  page.on("request", (request) => {
    if (request.url().includes("/api/apply/submit")) submits += 1;
  });
  const submit = page.getByRole("button", { name: "SUBMIT →" });
  const confirm = page.getByRole("button", { name: "CONFIRM · FINAL" });
  const cancel = page.getByRole("button", { name: "CANCEL" });

  // Double-click: only asks for confirmation.
  await submit.dblclick();
  await expect(confirm).toBeVisible();
  await cancel.click();

  // Enter held for longer than the confirm delay: key repeats do not confirm.
  await submit.focus();
  const start = Date.now();
  while (Date.now() - start < 1500) await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(confirm).toBeVisible();
  await cancel.click();

  // Enter in the repository field.
  await page.getByLabel("GITHUB URL").press("Enter");
  await expect(page.getByText("VERIFIED", { exact: true })).toBeVisible();
  await expect(submit).toBeVisible();

  expect(submits).toBe(0);
  expect((await getSubmission(user.id))?.status).toBe("draft");
});

test("APPLY-012 submitted state persists", async ({ createUser, github }) => {
  const user = await createUser();
  const { page } = user;
  const repo = await readyToSubmit(page, user.id, github);
  await confirmSubmit(page);
  const id = await page.locator(".apply-id").innerText();
  await setRepoOutcome(repo, "not_found");

  for (const visit of ["reload", "revisit"]) {
    if (visit === "reload") await page.reload();
    else {
      await page.goto("/profile");
      await page.goto("/apply");
    }
    await expect(page.locator(".apply-id"), visit).toHaveText(id);
    await expect(page.getByLabel("YOUR PARTS"), visit).toHaveValue(PARTS);
    await expect(page.getByLabel("HARDEST PROBLEM YOU SOLVED"), visit).toHaveValue(HARDEST);
    for (const label of ["GITHUB URL", "LIVE PROJECT URL", "YOUR PARTS", "HARDEST PROBLEM YOU SOLVED"]) {
      await expect(page.getByLabel(label), `${visit}: ${label}`).not.toBeEditable();
    }
    await expect(page.getByRole("button", { name: /SUBMIT|CONFIRM/ }), visit).toHaveCount(0);
    // The facts from submit time.
    const facts = page.locator(".apply-evidence");
    await expect(facts, visit).toContainText("120");
    await expect(facts, visit).toContainText("30 / 120 · 25%");
    await expect(facts, visit).toContainText("TypeScript 90% · CSS 10%");
  }
});

test("APPLY-013 submitted in another tab", async ({ createUser, github }) => {
  for (const action of ["type", "submit"]) {
    const user = await createUser();
    const stale = user.page;
    await readyToSubmit(stale, user.id, github);
    const other = await user.context.newPage();
    await other.goto("/apply");
    await expect(other.getByText("VERIFIED", { exact: true })).toBeVisible();
    await confirmSubmit(other);
    const stored = await getSubmission(user.id);
    expect(stored?.status).toBe("submitted");

    const notice = stale.getByText("You have already submitted for this cycle.", { exact: true }).first();
    if (action === "type") {
      await stale.getByLabel("YOUR PARTS").fill(`${PARTS} Typed too late.`);
      await expect(notice).toBeVisible();
    } else await confirmSubmit(stale, notice);

    // It switches to the stored submission, which is unchanged.
    await expect(stale.getByRole("heading", { name: "SUBMISSION RECEIVED" }), action).toBeVisible();
    await expect(stale.getByLabel("YOUR PARTS"), action).toHaveValue(PARTS);
    await expect(stale.getByLabel("YOUR PARTS"), action).not.toBeEditable();
    expect(await getSubmission(user.id), action).toEqual(stored);
  }
});

test("APPLY-014 closed", async ({ createUser, github, cycle }) => {
  const empty = await createUser();
  const drafted = await createUser();
  await linkGitHub(drafted.page, github);
  const api = await drafted.api();
  expect((await api.put("/api/apply/draft", { parts: PARTS })).status).toBe(200);
  await api.dispose();
  await cycle.close();

  for (const [user, message] of [
    [empty, "Applications are closed. Nothing was submitted."],
    [drafted, "Applications are closed. This draft was not submitted."],
  ] as const) {
    const { page } = user;
    await page.goto("/apply");
    await expect(page.getByText(message)).toBeVisible();
    for (const label of ["GITHUB URL", "LIVE PROJECT URL", "YOUR PARTS", "HARDEST PROBLEM YOU SOLVED"]) {
      await expect(page.getByLabel(label), label).not.toBeEditable();
    }
    await expect(page.getByRole("button", { name: /SUBMIT|CONFIRM/ })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /LINK GITHUB|relink/ })).toHaveCount(0);
  }
});

test("APPLY-015 deadline passes mid-session", async ({ createUser, github, cycle }) => {
  // Typing after the deadline.
  const typist = await createUser();
  await typist.page.goto("/apply");
  await hydrated(typist.page.getByLabel("YOUR PARTS"));
  await cycle.close();
  await typist.page.getByLabel("YOUR PARTS").fill(PARTS);
  await expect(closedNotice(typist.page)).toBeVisible();
  expect(await getSubmission(typist.id)).toBeNull();

  // Pressing submit after the deadline.
  await cycle.open();
  const submitter = await createUser();
  await readyToSubmit(submitter.page, submitter.id, github);
  const saved = await getSubmission(submitter.id);
  await cycle.close();
  await confirmSubmit(submitter.page, closedNotice(submitter.page));
  expect(await getSubmission(submitter.id)).toEqual(saved);
  expect(saved?.status).toBe("draft");
});

test("APPLY-017 session ends mid-form", async ({ createUser, github }) => {
  const login = "/login?redirectTo=/apply";
  const typist = await createUser();
  await typist.page.goto("/apply");
  await hydrated(typist.page.getByLabel("YOUR PARTS"));
  await typist.context.clearCookies();
  await typist.page.getByLabel("YOUR PARTS").fill(PARTS);
  await expect(typist.page).toHaveURL(login);
  expect(await getSubmission(typist.id)).toBeNull();

  const submitter = await createUser();
  await readyToSubmit(submitter.page, submitter.id, github);
  await submitter.context.clearCookies();
  await confirmSubmit(submitter.page, submitter.page.getByText("ESTABLISH SIGNAL"));
  await expect(submitter.page).toHaveURL(login);
  expect((await getSubmission(submitter.id))?.status).toBe("draft");
});

const SUBMIT_FAILURES = [
  { outcome: "not_found", message: "Repository not found, or it is private", repoError: true },
  { outcome: "private", message: "The repository must be public", repoError: true },
  { outcome: "not_contributor", message: "Your GitHub account has no commits in this repository", repoError: true },
  { outcome: "rate_limited", message: "GitHub is busy. Try again later.", repoError: false },
  { outcome: "pending", message: "GitHub is still preparing statistics. Try again shortly.", repoError: false },
  { outcome: "server_error", message: "GitHub did not answer. Try again shortly.", repoError: false },
];

test("APPLY-018 submit-time failures", async ({ createUser, github }) => {
  // Six full link-and-verify round trips, and "pending" waits on the server.
  test.slow();
  for (const { outcome, message, repoError } of SUBMIT_FAILURES) {
    const user = await createUser();
    const { page } = user;
    const repo = await readyToSubmit(page, user.id, github);
    await setRepoOutcome(repo, outcome, outcome === "pending" ? 10 : undefined);
    await confirmSubmit(page, page.getByRole("alert").filter({ hasText: message }));

    // Not submitted, answers kept.
    expect((await getSubmission(user.id))?.status, outcome).toBe("draft");
    await expect(page.getByLabel("YOUR PARTS"), outcome).toHaveValue(PARTS);
    await expect(page.getByLabel("HARDEST PROBLEM YOU SOLVED"), outcome).toHaveValue(HARDEST);
    if (repoError) {
      await expect.soft(page.getByText("ERROR", { exact: true }), outcome).toBeVisible();
      await expect.soft(page.getByRole("button", { name: "CHECK AGAIN" }), outcome).toBeVisible();
    } else {
      await expect.soft(page.getByRole("button", { name: "SUBMIT →" }), `${outcome}: can retry`).toBeEnabled();
    }
  }
});

test("APPLY-021 draft API refusals", async ({ createUser, github, cycle }) => {
  const user = await createUser();
  const api = await user.api();
  const path = "/api/apply/draft";

  expect((await api.put(path, { parts: chars(401) })).status).toBe(422);
  expect((await api.put(path, { parts: "a\u0000b" })).status).toBe(422);
  expect((await api.put(path, { repo_url: "not a url" })).status).toBe(422);
  const plain = await api.call("PUT", path, { text: JSON.stringify({ parts: PARTS }), contentType: "text/plain" });
  expect(plain.status).toBe(415);
  expect((await api.put(path, { parts: "x".repeat(17 * 1024) })).status).toBe(413);
  expect(await getSubmission(user.id)).toBeNull();

  // Submitted.
  await linkGitHub(user.page, github);
  const submitted = await api.post("/api/apply/submit", {
    repo_url: await github.repo("verified"),
    parts: PARTS,
    hardest_problem: HARDEST,
  });
  expect(submitted.status).toBe(200);
  const stored = await getSubmission(user.id);
  const again = await api.put(path, { parts: `${PARTS} changed` });
  expect(again.status).toBe(409);
  expect(again.body.error.code).toBe("already_submitted");
  expect(await getSubmission(user.id)).toEqual(stored);
  await api.dispose();

  // Closed.
  const late = await createUser();
  await cycle.close();
  const lateApi = await late.api();
  const closed = await lateApi.put(path, { parts: PARTS });
  expect(closed.status).toBe(403);
  expect(closed.body.error.code).toBe("applications_closed");
  expect(await getSubmission(late.id)).toBeNull();
  await lateApi.dispose();
});

test("GH-005 logged out", async ({ page }) => {
  for (const path of ["/api/github/link", "/api/github/callback"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL("/login?redirectTo=/apply");
  }
});

test("GH-022 repo check API", async ({ createUser, github }) => {
  const user = await createUser();
  const api = await user.api();
  const path = "/api/apply/repo-check";

  const unlinked = await api.post(path, { repo_url: await github.repo("verified") });
  expect(unlinked.status).toBe(200);
  expect(unlinked.body.data.result).toBe("github_not_linked");

  // The fake GitHub reports commits for whichever account the app asked about.
  const account = await linkGitHub(user.page, github);
  const linked = await api.post(path, { repo_url: await github.repo("verified"), login: "someone-else" });
  expect(linked.status).toBe(200);
  expect(linked.body.data.result).toBe("verified");
  const logins = linked.body.data.stats.contributors.map((c: { login: string }) => c.login);
  expect(logins).toContain(account.login);
  expect(logins).not.toContain("someone-else");
  expect((await getProfile(user.id))?.githubLogin).toBe(account.login);

  expect((await api.post(path, { repo_url: "abc" })).status).toBe(422);
  expect((await api.post(path, { repo_url: `github.com/o/${"r".repeat(1100)}` })).status).toBe(413);
  await api.dispose();
});

// --- Tranche 5 ---

const submitButton = (page: Page) => page.getByRole("button", { name: "SUBMIT →" });
const countOf = (page: Page, field: "parts" | "hardest_problem") => page.locator(`#${field}-count`);

test("APPLY-001 first visit", async ({ createUser }) => {
  const user = await createUser();
  const { page } = user;
  await page.goto("/apply");

  await expect(page.getByText("SUBMISSION // CYCLE 01")).toBeVisible();
  await expect(page.locator(".apply-name")).toHaveText(user.name!);
  await expect(page.locator(".apply-meta")).toHaveText(`CSE · YEAR 2 · ${user.memberId}`);
  await expect(page.getByText("NOTHING SAVED YET")).toBeVisible();
  await expect(page.getByRole("link", { name: "LINK GITHUB" })).toBeVisible();
  // The repository field is locked and has no status row.
  await expect(page.getByLabel("GITHUB URL")).toBeDisabled();
  await expect(page.locator("#repo_url-status")).toHaveCount(0);
  await expect(page.getByLabel("YOUR PARTS")).toBeEditable();
  await expect(page.getByLabel("HARDEST PROBLEM YOU SOLVED")).toBeEditable();
  await expect(submitButton(page)).toBeDisabled();
  await expect(page.locator("#apply-missing")).toContainText("// to submit: link GitHub · ");
});

test("APPLY-005 counters", async ({ createUser, github }) => {
  const { page } = await createUser();
  await linkGitHub(page, github);
  await verifyRepo(page, await github.repo("verified"));
  const parts = page.getByLabel("YOUR PARTS");
  const hardest = page.getByLabel("HARDEST PROBLEM YOU SOLVED");
  await hydrated(parts);

  const fill = async (field: Locator, value: string) => {
    await field.fill(value);
  };
  // 149, 150, 400, 401 characters.
  const counts: [number, string][] = [
    [149, "149/400 · MIN 150"],
    [150, "150/400 · MIN 150"],
    [400, "400/400 · MIN 150"],
    [401, "401/400 · OVER BY 1, NOT SAVED"],
  ];
  for (const [n, text] of counts) {
    await fill(parts, chars(n));
    await expect(countOf(page, "parts"), String(n)).toHaveText(text);
  }

  // Surrounding spaces are not counted; 150 spaces are nothing; an emoji is one character.
  await fill(parts, ` ${chars(150)} `);
  await expect(countOf(page, "parts")).toHaveText("150/400 · MIN 150");
  await fill(parts, " ".repeat(150));
  await expect(countOf(page, "parts")).toHaveText("0/400 · MIN 150");
  await fill(parts, "😀".repeat(150));
  await expect(countOf(page, "parts")).toHaveText("150/400 · MIN 150");

  // SUBMIT is enabled only when both answers are 150 to 400.
  const combos: [parts: string, hardest: string, enabled: boolean][] = [
    [chars(149), chars(150), false],
    [chars(150), chars(149), false],
    [chars(401), chars(150), false],
    [chars(150), chars(401), false],
    [" ".repeat(150), chars(150), false],
    [chars(150), chars(400), true],
    ["😀".repeat(150), chars(150), true],
  ];
  for (const [p, h, enabled] of combos) {
    await fill(parts, p);
    await fill(hardest, h);
    const label = `${[...p.trim()].length} and ${[...h.trim()].length}`;
    if (enabled) await expect(submitButton(page), label).toBeEnabled();
    else await expect(submitButton(page), label).toBeDisabled();
  }
});

test("APPLY-007 clearing", async ({ createUser }) => {
  const user = await createUser();
  const { page } = user;
  await page.goto("/apply");
  const parts = page.getByLabel("YOUR PARTS");
  const hardest = page.getByLabel("HARDEST PROBLEM YOU SOLVED");
  await hydrated(parts);

  await parts.fill(PARTS);
  await hardest.fill(HARDEST);
  await expect.poll(async () => (await getSubmission(user.id))?.hardestProblem).toBe(HARDEST);
  expect((await getSubmission(user.id))?.parts).toBe(PARTS);

  await parts.fill("");
  await hardest.fill("");
  await expect.poll(async () => (await getSubmission(user.id))?.parts ?? "").toBe("");
  await expect.poll(async () => (await getSubmission(user.id))?.hardestProblem ?? "").toBe("");
  await expect(page.getByText(/DRAFT SAVED/)).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("YOUR PARTS")).toHaveValue("");
  await expect(page.getByLabel("HARDEST PROBLEM YOU SOLVED")).toHaveValue("");
});

test("APPLY-008 save failure and recovery", async ({ createUser }) => {
  const user = await createUser();
  const { page } = user;
  await page.goto("/apply");
  const parts = page.getByLabel("YOUR PARTS");
  await hydrated(parts);
  const isPut = (route: Route) => route.request().method() === "PUT";

  // 1. Saves fail with 500: the page keeps the text and retries.
  const failing = (route: Route) =>
    isPut(route)
      ? route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ data: null, error: { code: "internal_error", message: "boom" } }) })
      : route.fallback();
  await page.route("**/api/apply/draft", failing);
  await parts.fill(PARTS);
  await expect(page.getByText("NOT SAVED // RETRYING")).toBeVisible();
  await expect(parts).toHaveValue(PARTS);
  expect(await getSubmission(user.id)).toBeNull();

  // 2. Restored: it saves by itself, within about 5 s, without typing.
  await page.unroute("**/api/apply/draft", failing);
  await expect(page.getByText(/DRAFT SAVED \d\d:\d\d/)).toBeVisible({ timeout: 15_000 });
  expect((await getSubmission(user.id))?.parts).toBe(PARTS);

  // 3. Saves refused with 422: "NOT SAVED", and no retry loop.
  const refusing = (route: Route) =>
    isPut(route)
      ? route.fulfill({ status: 422, contentType: "application/json", body: JSON.stringify({ data: null, error: { code: "validation_error", message: "no" } }) })
      : route.fallback();
  await page.route("**/api/apply/draft", refusing);
  const next = `${PARTS} And one more thing.`;
  await parts.fill(next);
  await expect(page.getByText("NOT SAVED", { exact: true })).toBeVisible();
  await expect(parts).toHaveValue(next);
  await expect(page.getByText("NOT SAVED // RETRYING")).toHaveCount(0);
  expect((await getSubmission(user.id))?.parts).toBe(PARTS);
});

test("APPLY-011 cancel confirmation", async ({ createUser, github }) => {
  const user = await createUser();
  const { page } = user;
  await readyToSubmit(page, user.id, github);
  let submits = 0;
  page.on("request", (request) => {
    if (request.url().includes("/api/apply/submit")) submits += 1;
  });
  const confirm = page.getByRole("button", { name: "CONFIRM · FINAL" });
  const armed = async () => {
    await submitButton(page).click();
    await expect(confirm).toBeVisible();
  };
  const back = async (label: string) => {
    await expect(submitButton(page), label).toBeVisible();
    await expect(confirm, label).toHaveCount(0);
  };

  // CANCEL.
  await armed();
  await page.getByRole("button", { name: "CANCEL" }).click();
  await back("cancel");
  // Escape.
  await armed();
  await page.keyboard.press("Escape");
  await back("escape");
  // Editing a field.
  await armed();
  await page.getByLabel("YOUR PARTS").fill(`${PARTS} Edited.`);
  await back("edit");

  expect(submits).toBe(0);
  expect((await getSubmission(user.id))?.status).toBe("draft");
});
