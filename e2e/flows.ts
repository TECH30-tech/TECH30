// Steps that several tests repeat.
import { expect, type Locator, type Page } from "@playwright/test";

interface Account {
  login: string;
  id: number;
}
interface GitHub {
  account(): Promise<Account>;
  use(account: Account): Promise<void>;
}

export const BRAND_DOMAIN = process.env.NEXT_PUBLIC_BRAND_DOMAIN || "tech30.in";

/** A valid answer: 150 to 400 characters. */
export const ANSWER =
  "I built the sign-in flow, the admin approval screen and the leaderboard queries for this project, end to end.";
export const PARTS = `${ANSWER} Parts: auth, admin, ranking. ${ANSWER}`;
export const HARDEST = `${ANSWER} The hardest bug was a cache that served stale lists. ${ANSWER}`;

/** `n` characters of readable text. */
export const chars = (n: number) => "abcdefghij ".repeat(Math.ceil(n / 11)).slice(0, n).trimEnd().padEnd(n, "x");

export const NOT_FOUND = /this page could not be found/i;

/** Presses LINK GITHUB with a new fake account and waits for the round trip. */
export async function linkGitHub(page: Page, github: GitHub, account?: Account) {
  const chosen = account ?? (await github.account());
  if (account) await github.use(account);
  await page.goto("/apply");
  await page.getByRole("link", { name: "LINK GITHUB" }).click();
  await expect(page.getByText("GitHub linked.")).toBeVisible();
  return chosen;
}

/** Types a repository and waits until it is verified. */
export async function verifyRepo(page: Page, repoUrl: string) {
  const input = page.getByLabel("GITHUB URL");
  // Before the page hydrates, a fill changes the DOM but fires no handler (and React
  // later resets the field). Retry until the app has sent its repository check.
  await expect(async () => {
    await input.fill("");
    await Promise.all([
      page.waitForResponse((response) => /\/api\/apply\/repo-check/.test(response.url()), { timeout: 3000 }),
      input.fill(repoUrl),
    ]);
  }).toPass({ timeout: 20_000 });
  await expect(page.getByText("VERIFIED", { exact: true })).toBeVisible();
}

/** Changes what the fake GitHub answers for a repository made with `github.repo`. */
export async function setRepoOutcome(repoUrl: string, outcome: string, pending?: number) {
  const repo = repoUrl.replace(/^github\.com\//, "");
  const response = await fetch(`${process.env.GITHUB_API_URL}/__control/repo`, {
    method: "POST",
    body: JSON.stringify({ repo, outcome, pending }),
  });
  if (!response.ok) throw new Error(`Fake GitHub refused ${repo}: ${await response.text()}`);
}

/** Opens the avatar menu in the nav. */
export async function openProfileMenu(page: Page) {
  const menu = page.getByRole("button", { name: "profile", exact: true });
  await hydrated(menu);
  await menu.click();
  await expect(page.getByRole("link", { name: /View Credential/ })).toBeVisible();
}

export async function fillAnswers(page: Page) {
  await page.getByLabel("YOUR PARTS").fill(PARTS);
  await page.getByLabel("HARDEST PROBLEM YOU SOLVED").fill(HARDEST);
}

/**
 * Presses CONFIRM · FINAL until `outcome` shows. The app ignores a confirm in the
 * first 600 ms after arming, so an early click is simply tried again.
 */
export async function confirmArmed(page: Page, outcome = page.getByRole("heading", { name: "SUBMISSION RECEIVED" })) {
  const confirm = page.getByRole("button", { name: "CONFIRM · FINAL" });
  await expect(confirm).toBeVisible();
  await expect(async () => {
    // Once a click is accepted the button is gone, so a slow answer is only waited for.
    if (await confirm.isVisible()) await confirm.click({ timeout: 1000 });
    await expect(outcome).toBeVisible({ timeout: 1000 });
  }).toPass();
}

/** SUBMIT →, then confirm. */
export async function confirmSubmit(page: Page, outcome?: Locator) {
  await page.getByRole("button", { name: "SUBMIT →" }).click();
  await confirmArmed(page, outcome);
}

/** React has attached its handlers to the element: it is safe to click or fill. */
export async function hydrated(locator: Locator) {
  await expect
    .poll(() => locator.evaluate((el) => Object.keys(el).some((key) => key.startsWith("__reactProps"))))
    .toBe(true);
}

/** Nothing (such as a dimmed overlay) sits on top of the element's centre. */
export const isOnTop = (locator: Locator) =>
  locator.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return top === el || el.contains(top);
  });

/** The admin page narrowed to one user's row. */
export async function openAdminRow(page: Page, tab: "Pending" | "Probationary" | "Members", email: string) {
  await page.goto("/admin");
  const tabButton = page.getByRole("button", { name: new RegExp(`^${tab}`, "i") });
  await hydrated(tabButton);
  await tabButton.click();
  await page.getByPlaceholder("Search name / email / member id").fill(email);
}

export async function expectNoAdminLink(page: Page) {
  const menu = page.getByRole("button", { name: "profile", exact: true });
  if (await menu.count()) await menu.click();
  await expect(page.getByRole("link", { name: /^admin/i })).toHaveCount(0);
}
