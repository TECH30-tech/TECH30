import type { Page } from "@playwright/test";
import { getProfile, getSubmission } from "../db";
import { expect, test } from "../fixtures";
import {
  confirmSubmit,
  fillAnswers,
  hydrated,
  linkGitHub,
  PARTS,
  setRepoOutcome,
  verifyRepo,
} from "../flows";

const isCheck = (url: string) => /\/api\/apply\/repo-check/.test(url);
const submitButton = (page: Page) => page.getByRole("button", { name: "SUBMIT →" });
const status = (page: Page) => page.locator("#repo_url-status");

/** Counts the repository checks a page sends. */
function countChecks(page: Page) {
  const seen: string[] = [];
  page.on("request", (request) => {
    if (isCheck(request.url())) seen.push(request.postData() ?? "");
  });
  return seen;
}

/** Types a repository and waits until the app has sent its check (any answer). */
async function enterRepo(page: Page, repoUrl: string) {
  const input = page.getByLabel("GITHUB URL");
  // Same reasoning as verifyRepo: before hydration a fill fires no handler.
  await expect(async () => {
    await input.fill("");
    await Promise.all([
      page.waitForResponse((response) => isCheck(response.url()), { timeout: 3000 }),
      input.fill(repoUrl),
    ]);
  }).toPass({ timeout: 20_000 });
}

/** One value of the evidence panel, by its label (COMMITS, CONTRIBUTORS, LANGUAGES, LAST COMMIT). */
const stat = (page: Page, term: string) =>
  page
    .locator(".apply-evidence dl > div")
    .filter({ has: page.locator("dt", { hasText: new RegExp(`^${term}$`) }) })
    .locator("dd");

/** A linked user on /apply with both answers filled, so only the repository can block SUBMIT. */
async function linkedWithAnswers<U extends { page: Page }>(createUser: () => Promise<U>, github: Parameters<typeof linkGitHub>[1]) {
  const user = await createUser();
  await linkGitHub(user.page, github);
  await hydrated(user.page.getByLabel("YOUR PARTS"));
  await fillAnswers(user.page);
  return user;
}

test("GH-002 relink", async ({ createUser, github }) => {
  const user = await createUser();
  const { page } = user;
  const first = await linkGitHub(page, github);
  await expect(page.getByText(`linked as ${first.login} · relink`)).toBeVisible();

  // Choose another account, then press "relink".
  const second = await github.account();
  await page.getByRole("link", { name: "relink" }).click();
  await expect(page.getByText("GitHub linked.")).toBeVisible();
  await expect(page.getByText(`linked as ${second.login} · relink`)).toBeVisible();
  expect(second.login).not.toBe(first.login);
  expect((await getProfile(user.id))?.githubLogin).toBe(second.login);
});

test("GH-003 link keeps the draft", async ({ createUser, github }) => {
  const user = await createUser();
  const { page } = user;
  const account = await github.account();
  await page.goto("/apply");
  await hydrated(page.getByLabel("YOUR PARTS"));
  await page.getByLabel("YOUR PARTS").fill(PARTS);
  // Immediately: no wait for "DRAFT SAVED". Leaving the page must save it.
  await page.getByRole("link", { name: "LINK GITHUB" }).click();

  await expect(page.getByText("GitHub linked.")).toBeVisible();
  await expect(page.getByText(`linked as ${account.login} · relink`)).toBeVisible();
  await expect(page.getByLabel("YOUR PARTS")).toHaveValue(PARTS);
  expect((await getSubmission(user.id))?.parts).toBe(PARTS);
});

test("GH-010 verified", async ({ createUser, github }) => {
  const user = await createUser();
  const { page } = user;
  await linkGitHub(page, github);
  const repo = await github.repo("verified");

  // Hold the answer so the CHECKING state can be seen.
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/apply/repo-check", async (route) => {
    await held;
    await route.fallback();
  });
  const input = page.getByLabel("GITHUB URL");
  await hydrated(input);
  await input.fill(repo);
  await expect(status(page)).toContainText("CHECKING");
  release();

  await expect(status(page)).toContainText("VERIFIED");
  await expect(status(page)).toContainText("You have commits in this repository.");
  await expect(stat(page, "COMMITS")).toHaveText("120");
  await expect(stat(page, "CONTRIBUTORS")).toHaveText("2");
  await expect(stat(page, "LANGUAGES")).toHaveText("TypeScript 90% · CSS 10%");
  await expect(stat(page, "LAST COMMIT")).toHaveText(/ago$/);
  await expect(page.getByText("YOUR SHARE OF COMMITS").locator("xpath=following-sibling::span")).toHaveText(
    "30 / 120 · 25%",
  );
  await expect(page.locator(".apply-fork")).toHaveCount(0);
});

test("GH-011 fork", async ({ createUser, github }) => {
  const user = await linkedWithAnswers(createUser, github);
  const { page } = user;
  await verifyRepo(page, await github.repo("fork"));

  const banner = page.locator(".apply-fork");
  await expect(banner).toHaveText("FORKthis repository is a fork owned by t30-e2e");
  await expect(submitButton(page)).toBeEnabled();

  // Submitting is allowed and the banner stays.
  await confirmSubmit(page);
  await expect(banner).toBeVisible();
  expect((await getSubmission(user.id))?.status).toBe("submitted");
});

/** The repository is refused with `message` and SUBMIT stays disabled. */
async function expectRefused(page: Page, repoUrl: string, message: string) {
  await enterRepo(page, repoUrl);
  await expect(status(page)).toContainText("ERROR");
  await expect(status(page)).toContainText(message);
  await expect(page.getByText("VERIFIED", { exact: true })).toHaveCount(0);
  await expect(submitButton(page)).toBeDisabled();
}

test("GH-012 private", async ({ createUser, github }) => {
  const { page } = await linkedWithAnswers(createUser, github);
  await expectRefused(page, await github.repo("private"), "This repository is private. Make it public.");
});

test("GH-013 not found", async ({ createUser, github }) => {
  const { page } = await linkedWithAnswers(createUser, github);
  await expectRefused(page, await github.repo("not_found"), "Repository not found, or it is private.");
});

test("GH-014 not a contributor", async ({ createUser, github }) => {
  const { page } = await linkedWithAnswers(createUser, github);
  await expectRefused(
    page,
    await github.repo("not_contributor"),
    "Your GitHub account has no commits in this repository.",
  );
});

test("GH-016 GitHub rate limit", async ({ createUser, github }) => {
  const { page } = await linkedWithAnswers(createUser, github);
  await expectRefused(page, await github.repo("rate_limited"), "GitHub is busy. Try again in 60 s.");
  await expect(page.getByRole("button", { name: "CHECK AGAIN" })).toBeVisible();
});

test("GH-017 statistics pending, short and long", async ({ createUser, github }) => {
  const { page } = await linkedWithAnswers(createUser, github);

  // 1. One pending answer: the server's own short retry is enough.
  await verifyRepo(page, await github.repo("pending", { pending: 1 }));

  // 2. Five: the server gives up for now and the page asks again by itself after about 10 s.
  const long = await github.repo("pending", { pending: 5 });
  await page.getByLabel("GITHUB URL").fill(long);
  await expect(status(page)).toContainText("GitHub is preparing statistics.", { timeout: 15_000 });
  await expect(status(page)).toContainText("CHECKING");
  await expect(page.getByText("VERIFIED", { exact: true })).toBeVisible({ timeout: 30_000 });
});

test("GH-019 server error and retry", async ({ createUser, github }) => {
  const { page } = await linkedWithAnswers(createUser, github);
  const repo = await github.repo("server_error");
  await enterRepo(page, repo);
  await expect(status(page)).toContainText("GitHub did not answer. Try again shortly.");
  await expect(submitButton(page)).toBeDisabled();

  await setRepoOutcome(repo, "verified");
  await page.getByRole("button", { name: "CHECK AGAIN" }).click();
  await expect(page.getByText("VERIFIED", { exact: true })).toBeVisible();
  await expect(submitButton(page)).toBeEnabled();
});

test("GH-020 URL formats", async ({ createUser, github }) => {
  const user = await createUser();
  const { page } = user;
  await linkGitHub(page, github);
  const checks = countChecks(page);

  // 1. All of these name a repository.
  const forms: ((repo: string) => string)[] = [
    (repo) => `github.com/${repo}`,
    (repo) => `https://github.com/${repo}`,
    (repo) => `github.com/${repo}/`,
    (repo) => `github.com/${repo}.git`,
  ];
  for (const form of forms) {
    const repo = (await github.repo("verified")).replace(/^github\.com\//, "");
    await verifyRepo(page, form(repo));
  }
  expect(checks).toHaveLength(forms.length);

  // 2. These do not: a message, and no request.
  const input = page.getByLabel("GITHUB URL");
  const before = checks.length;
  const bad = [
    "abc",
    "http://github.com/o/r",
    "gitlab.com/o/r",
    "github.com/o",
    "github.com/o/r/tree/main",
    "github.com/o/..",
    `github.com/o/${"r".repeat(201 - "github.com/o/".length)}`,
  ];
  for (const value of bad) {
    await input.fill(value);
    await input.blur(); // checks at once instead of after the typing pause
    await expect(status(page), value).toContainText("Use a URL like github.com/owner/repo.");
    await expect(page.getByText("VERIFIED", { exact: true }), value).toHaveCount(0);
  }
  expect(checks.length).toBe(before);

  // 3. A saved draft comes back as the plain address and is rechecked once. A second user:
  // an account may send only 5 checks in a row (then 10 a minute), and step 1 used 4.
  const second = await createUser();
  await linkGitHub(second.page, github);
  const repo = (await github.repo("verified")).replace(/^github\.com\//, "");
  await verifyRepo(second.page, `github.com/${repo}.git`);
  await expect.poll(async () => (await getSubmission(second.id))?.repoName).toBe(repo.split("/")[1]);
  const reloaded = countChecks(second.page);
  await second.page.reload();
  await expect(second.page.getByLabel("GITHUB URL")).toHaveValue(`https://github.com/${repo}`);
  await expect(second.page.getByText("VERIFIED", { exact: true })).toBeVisible();
  expect(reloaded).toHaveLength(1);
});

test("GH-021 changing the URL", async ({ createUser, github }) => {
  const { page } = await linkedWithAnswers(createUser, github);
  const input = page.getByLabel("GITHUB URL");
  await hydrated(input);

  // A would verify, but its answer is held back. B is refused. C is a fork, so its result looks different.
  const a = await github.repo("verified");
  const b = await github.repo("not_contributor");
  const c = await github.repo("fork");
  const name = (url: string) => url.replace(/^github\.com\//, "");
  const gates = new Map<string, () => void>();
  const gate = (url: string) => new Promise<void>((resolve) => gates.set(name(url), resolve));
  const held = [gate(a), gate(c)];
  await page.route("**/api/apply/repo-check", async (route) => {
    const body = route.request().postData() ?? "";
    for (const [repo, promise] of [[name(a), held[0]], [name(c), held[1]]] as const) {
      if (body.includes(repo)) await promise;
    }
    await route.fallback();
  });

  // 1. A is asked, then the URL changes to B before A answers.
  const aSent = page.waitForRequest((r) => isCheck(r.url()) && (r.postData() ?? "").includes(name(a)));
  await input.fill(a);
  await aSent;
  await input.fill(b);
  await expect(status(page)).toContainText("Your GitHub account has no commits in this repository.");

  // 2. A's answer arrives late. The screen still belongs to B.
  const aAnswered = page.waitForResponse((r) => isCheck(r.url()) && (r.request().postData() ?? "").includes(name(a)));
  gates.get(name(a))!();
  await aAnswered;
  // Two frames: React has drawn whatever the late answer caused.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await expect(status(page)).toContainText("Your GitHub account has no commits in this repository.");
  await expect(page.getByText("VERIFIED", { exact: true })).toHaveCount(0);
  await expect(submitButton(page)).toBeDisabled();

  // 3. C: SUBMIT stays disabled while it is checked, and opens only when C verifies.
  await input.fill(c);
  await expect(status(page)).toContainText("CHECKING");
  await expect(submitButton(page)).toBeDisabled();
  gates.get(name(c))!();
  await expect(page.getByText("VERIFIED", { exact: true })).toBeVisible();
  await expect(page.locator(".apply-fork")).toContainText("t30-e2e");
  await expect(submitButton(page)).toBeEnabled();
});
