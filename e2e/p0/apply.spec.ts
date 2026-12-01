import { getProfile, getSubmission, db } from "../db";
import { expect, test } from "../fixtures";
import { chars, confirmArmed, confirmSubmit, fillAnswers, HARDEST, linkGitHub, PARTS, verifyRepo } from "../flows";

test("APPLY-003 draft autosave", async ({ createUser }) => {
  const user = await createUser();
  const { page } = user;
  await page.goto("/apply");
  await expect(page.getByText("NOTHING SAVED YET")).toBeVisible();

  // Hold the save so "SAVING…" can be seen.
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/apply/draft", async (route) => {
    if (route.request().method() === "PUT") await held;
    await route.fallback();
  });
  await page.getByLabel("YOUR PARTS").fill(PARTS);
  await expect(page.getByText("SAVING…")).toBeVisible();
  release();
  await expect(page.getByText(/DRAFT SAVED \d\d:\d\d/)).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("YOUR PARTS")).toHaveValue(PARTS);
  expect((await getSubmission(user.id))?.parts).toBe(PARTS);
});

test("APPLY-009 submit with confirmation", async ({ createUser, github }) => {
  const user = await createUser();
  const { page } = user;
  const repo = await github.repo("verified");
  await linkGitHub(page, github);
  await verifyRepo(page, repo);
  await fillAnswers(page);

  await page.getByRole("button", { name: "SUBMIT →" }).click();
  await expect(page.getByRole("button", { name: "CONFIRM · FINAL" })).toBeVisible();
  await expect(page.getByRole("button", { name: "CANCEL" })).toBeVisible();
  await expect(page.getByText(/submitting is final/)).toBeVisible();
  await confirmArmed(page);

  await expect(page.getByRole("heading", { name: "SUBMISSION RECEIVED" })).toBeVisible();
  await expect(page.locator(".apply-id")).toHaveText(/^T30-SUB-[A-Za-z0-9]{8}$/);
  await expect(page.getByText("STATUS: SUBMITTED")).toBeVisible();
  await expect(page.getByLabel("YOUR PARTS")).not.toBeEditable();
  await expect(page.getByLabel("HARDEST PROBLEM YOU SOLVED")).not.toBeEditable();
  await expect(page.getByLabel("GITHUB URL")).not.toBeEditable();
  await expect(page.getByRole("button", { name: /SUBMIT|CONFIRM/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "relink" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "LINK GITHUB" })).toHaveCount(0);
  await expect(page.locator(".apply-evidence")).toContainText("120");
  expect(await getSubmission(user.id)).toMatchObject({ status: "submitted", parts: PARTS, hardestProblem: HARDEST });
});

test("APPLY-019 one GitHub account, one submission", async ({ createUser, github }) => {
  const first = await createUser();
  const second = await createUser();
  const account = await linkGitHub(first.page, github);
  const firstApi = await first.api();
  const submitted = await firstApi.post("/api/apply/submit", {
    repo_url: await github.repo("verified"),
    parts: PARTS,
    hardest_problem: HARDEST,
  });
  expect(submitted.status).toBe(200);
  await firstApi.dispose();

  const { page } = second;
  await linkGitHub(page, github, account);
  await verifyRepo(page, await github.repo("verified"));
  await fillAnswers(page);
  const taken = page.getByRole("alert").filter({ hasText: "This GitHub account already has a submission for this cycle" });
  await confirmSubmit(page, taken);

  // The second user keeps the draft, and nothing was submitted for them.
  await expect(page.getByLabel("YOUR PARTS")).toHaveValue(PARTS);
  await expect(page.getByLabel("HARDEST PROBLEM YOU SOLVED")).toHaveValue(HARDEST);
  expect(await getSubmission(second.id)).toMatchObject({ status: "draft", parts: PARTS, githubLogin: null });
});

test("APPLY-020 draft API", async ({ createUser }) => {
  const user = await createUser();
  const other = await createUser();
  const api = await user.api();

  const state = await api.get("/api/apply/draft");
  expect(state.status).toBe(200);
  expect(state.body.data).toMatchObject({ open: true, cycle: 1, submission: null });
  expect(typeof state.body.data.deadline).toBe("string");

  // Only the sent fields change.
  expect((await api.put("/api/apply/draft", { parts: PARTS })).status).toBe(200);
  expect((await api.put("/api/apply/draft", { hardest_problem: HARDEST })).status).toBe(200);
  expect(await getSubmission(user.id)).toMatchObject({ parts: PARTS, hardestProblem: HARDEST });
  // "" clears.
  expect((await api.put("/api/apply/draft", { parts: "" })).status).toBe(200);
  expect(await getSubmission(user.id)).toMatchObject({ parts: null, hardestProblem: HARDEST });
  const read = await api.get("/api/apply/draft");
  expect(read.body.data.submission).toMatchObject({ parts: null, hardest_problem: HARDEST });

  // Protected fields are ignored.
  const forged = await api.put("/api/apply/draft", {
    parts: PARTS,
    status: "submitted",
    cycle: 9,
    user_id: other.id,
    github_login: "someone-else",
    repo_snapshot: { stats: { total_commits: 999999 } },
  });
  expect(forged.status).toBe(200);
  const row = await getSubmission(user.id);
  expect(row).toMatchObject({ status: "draft", cycle: 1, userId: user.id, githubLogin: null, submittedAt: null });
  expect(row?.repoSnapshot).toBeNull();
  expect(await getSubmission(user.id, 9)).toBeNull();
  expect(await db().submission.count({ where: { userId: other.id } })).toBe(0);
  await api.dispose();
});

test("APPLY-022 submit API refusals", async ({ createUser, github, cycle }) => {
  const repo_url = "github.com/o/r";

  // Refused before GitHub is asked.
  const unlinked = await createUser();
  const unlinkedApi = await unlinked.api();
  const short = await unlinkedApi.post("/api/apply/submit", { repo_url, parts: chars(149), hardest_problem: HARDEST });
  expect(short.status).toBe(422);
  const missing = await unlinkedApi.post("/api/apply/submit", { repo_url, parts: PARTS });
  expect(missing.status).toBe(422);
  const noGitHub = await unlinkedApi.post("/api/apply/submit", { repo_url, parts: PARTS, hardest_problem: HARDEST });
  expect(noGitHub.status).toBe(403);
  expect(noGitHub.body.error.code).toBe("github_not_linked");
  expect((await getSubmission(unlinked.id))?.status).toBe("draft");
  await unlinkedApi.dispose();

  // Forged values lose against the server's own checks; a second submit is refused.
  const linked = await createUser();
  const account = await linkGitHub(linked.page, github);
  const api = await linked.api();
  const body = {
    repo_url: await github.repo("verified"),
    parts: PARTS,
    hardest_problem: HARDEST,
    status: "approved",
    github_login: "someone-else",
    stats: { total_commits: 999999 },
  };
  const accepted = await api.post("/api/apply/submit", body);
  expect(accepted.status).toBe(200);
  const stored = await getSubmission(linked.id);
  expect(stored).toMatchObject({ status: "submitted", githubLogin: account.login });
  expect(JSON.stringify(stored?.repoSnapshot)).not.toContain("999999");
  expect((stored?.repoSnapshot as { stats: { total_commits: number } }).stats.total_commits).toBe(120);
  const again = await api.post("/api/apply/submit", body);
  expect(again.status).toBe(409);
  expect(again.body.error.code).toBe("already_submitted");
  await api.dispose();

  // Closed.
  const late = await createUser();
  await cycle.close();
  const lateApi = await late.api();
  const closed = await lateApi.post("/api/apply/submit", { repo_url, parts: PARTS, hardest_problem: HARDEST });
  expect(closed.status).toBe(403);
  expect(closed.body.error.code).toBe("applications_closed");
  expect(await getSubmission(late.id)).toBeNull();
  await lateApi.dispose();
  expect((await getProfile(late.id))?.githubLogin).toBeNull();
});

test("GH-001 link", async ({ createUser, github }) => {
  const user = await createUser();
  const { page } = user;
  const account = await github.account();
  await page.goto("/apply");
  await page.getByRole("link", { name: "LINK GITHUB" }).click();

  await expect(page.getByText("GitHub linked.")).toBeVisible();
  await expect(page).toHaveURL("/apply");
  await expect(page.getByText(`linked as ${account.login} · relink`)).toBeVisible();
  await expect(page.getByRole("link", { name: "relink" })).toBeVisible();
  await expect(page.getByLabel("GITHUB URL")).toBeEnabled();

  // The message goes away on reload; the link stays.
  await page.reload();
  await expect(page.getByText("GitHub linked.")).toBeHidden();
  await expect(page.getByText(`linked as ${account.login} · relink`)).toBeVisible();
  expect((await getProfile(user.id))?.githubLogin).toBe(account.login);
});

test("GH-004 bad or missing state", async ({ createUser, github }) => {
  const linker = await createUser();
  const other = await createUser();
  const expired = (page: typeof linker.page) => page.getByText("The GitHub link expired. Try again.");

  // A callback URL that works once.
  const callbacks: string[] = [];
  linker.page.on("request", (request) => {
    if (request.url().includes("/api/github/callback")) callbacks.push(request.url());
  });
  const account = await linkGitHub(linker.page, github);
  expect(callbacks).toHaveLength(1);
  const spent = callbacks[0];

  // Wrong state, then none.
  await other.page.goto("/api/github/callback?code=x&state=wrong");
  await expect(other.page).toHaveURL("/apply");
  await expect(expired(other.page)).toBeVisible();
  await other.page.goto("/api/github/callback?code=x");
  await expect(expired(other.page)).toBeVisible();

  // Another account's callback URL, with its code and state.
  await other.page.goto(spent);
  await expect(expired(other.page)).toBeVisible();
  expect((await getProfile(other.id))?.githubLogin).toBeNull();

  // The same URL again, by the account that used it.
  await linker.page.goto(spent);
  await expect(expired(linker.page)).toBeVisible();
  expect((await getProfile(linker.id))?.githubLogin).toBe(account.login);
});
