import { randomInt } from "node:crypto";
import { test as base, expect, type Browser, type Page, type TestInfo } from "@playwright/test";
import type { Outcome } from "./fake-github";
import { recordHotReload } from "./hot-reload";
import { storageStateFor, type UserName } from "./users";

async function control(path: string, body: object) {
  const response = await fetch(`${process.env.GITHUB_API_URL}/__control/${path}`, {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Fake GitHub refused ${path}: ${await response.text()}`);
}

const github = {
  /**
   * A new repository URL that answers with `outcome`. Always new, because the
   * app caches GitHub answers per repository for ten minutes.
   */
  async repo(outcome: Outcome, options: { pending?: number } = {}) {
    const repo = `t30-e2e/${outcome}-${crypto.randomUUID().slice(0, 8)}`;
    await control("repo", { repo, outcome, ...options });
    return `github.com/${repo}`;
  },
  /** The account the next "LINK GITHUB" signs in as. */
  async account() {
    const id = randomInt(1, 2 ** 31);
    const account = { login: `octo-${id}`, id };
    await control("account", account);
    return account;
  },
};

// A signed-in page in its own browser context.
const pageFor =
  (name: UserName) =>
  async ({ browser }: { browser: Browser }, provide: (page: Page) => Promise<void>, testInfo: TestInfo) => {
    const context = await browser.newContext({ storageState: storageStateFor(name) });
    await recordHotReload(await context.newPage(), name, testInfo, provide);
    await context.close();
  };

export const test = base.extend<{
  memberPage: Page;
  probationaryPage: Page;
  pendingPage: Page;
  adminPage: Page;
  github: typeof github;
}>({
  // Playwright's own signed-out page, recorded like the others.
  page: ({ page }, provide, testInfo) => recordHotReload(page, "signed-out", testInfo, provide),
  memberPage: pageFor("member"),
  probationaryPage: pageFor("probationary"),
  pendingPage: pageFor("pending"),
  adminPage: pageFor("admin"),
  github: async ({}, provide) => provide(github),
});

export { expect };
