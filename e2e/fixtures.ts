import { randomInt } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import {
  test as base,
  expect,
  type Browser,
  type BrowserContext,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { buildMemberId } from "../lib/member-id";
import { Api, newApi, refreshCache, uniqueIp } from "./api";
import { closeCycle, db, openCycle, removeCycle, restoreCycle } from "./db";
import type { Outcome } from "./fake-github";
import { recordHotReload } from "./hot-reload";
import { sessionCookies } from "./session";
import { emailFor, storageStateFor, type UserName } from "./users";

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
  /** Chooses an account made earlier: two users can then link the same one. */
  async use(account: { login: string; id: number }) {
    await control("account", account);
  },
};

/**
 * Adds this test's `x-real-ip` to every request the page makes to the app's
 * API, and only those: the fake GitHub and Supabase never see it.
 */
async function addIp(context: BrowserContext, ip: string) {
  // Turbopack's dev socket keeps sending "restart" and "reloadPage" ("HMR hash mismatch")
  // to every page, several times a second. A page that reloads under a test loses what it
  // was doing. Those two messages are dropped; hot reload itself is not tested.
  await context.routeWebSocket(/\/_next\//, (socket) => {
    const server = socket.connectToServer();
    socket.onMessage((message) => server.send(message));
    server.onMessage((message) => {
      if (typeof message === "string" && /"type":\s*"(reloadPage|restart)"/.test(message)) return;
      socket.send(message);
    });
    socket.onClose((code, reason) => server.close({ code, reason }));
    server.onClose((code, reason) => socket.close({ code, reason }));
  });
  await context.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(process.env.NEXT_PUBLIC_APP_URL!).origin) return route.fallback();
    return route.continue({ headers: { ...route.request().headers(), "x-real-ip": ip } });
  });
}

// A signed-in page in its own browser context.
const pageFor =
  (name: UserName) =>
  async (
    { browser, ip }: { browser: Browser; ip: string },
    provide: (page: Page) => Promise<void>,
    testInfo: TestInfo,
  ) => {
    const context = await browser.newContext({ storageState: storageStateFor(name) });
    await addIp(context, ip);
    await recordHotReload(await context.newPage(), name, testInfo, provide);
    await context.close();
  };

export interface NewUser {
  status?: "member" | "probationary" | "pending";
  isAdmin?: boolean;
  isOwner?: boolean;
  name?: string | null;
  branch?: string | null;
  year?: number | null;
  role?: string | null;
  headline?: string | null;
  bio?: string | null;
  links?: string[];
  resumeUrl?: string | null;
  cohort?: number | null;
}

export interface TestUser {
  id: string;
  email: string;
  name: string | null;
  memberId: string;
  context: BrowserContext;
  /** One page in the user's signed-in context. */
  page: Page;
  /** API calls as this user. */
  api: () => Promise<Api>;
}

let admin: ReturnType<typeof createClient>["auth"]["admin"] | undefined;
const authAdmin = () =>
  (admin ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  }).auth.admin);

type Cycle = { open(): Promise<void>; close(): Promise<void>; remove(): Promise<void> };

export const test = base.extend<{
  /** This test's own `x-real-ip`. */
  ip: string;
  /** API calls without a session, from this test's address. */
  anonymousApi: Api;
  /** API calls as a saved user (member, admin, owner, …). */
  apiAs: (name: UserName) => Promise<Api>;
  createUser: (options?: NewUser) => Promise<TestUser>;
  refreshCache: () => Promise<void>;
  cycle: Cycle;
  memberPage: Page;
  probationaryPage: Page;
  pendingPage: Page;
  adminPage: Page;
  ownerPage: Page;
  github: typeof github;
}>({
  ip: async ({}, provide) => provide(uniqueIp()),
  // Playwright's own signed-out page, recorded like the others.
  page: async ({ page, ip }, provide, testInfo) => {
    await addIp(page.context(), ip);
    await recordHotReload(page, "signed-out", testInfo, provide);
  },
  anonymousApi: async ({ ip }, provide) => {
    const api = await newApi(undefined, ip);
    await provide(api);
    await api.dispose();
  },
  apiAs: async ({ ip }, provide) => {
    const made: Api[] = [];
    await provide(async (name) => {
      const api = await newApi(name, ip);
      made.push(api);
      return api;
    });
    await Promise.all(made.map((api) => api.dispose()));
  },
  createUser: async ({ browser, ip }, provide) => {
    const made: TestUser[] = [];
    await provide(async (options = {}) => {
      const slug = `u-${crypto.randomUUID().slice(0, 8)}`;
      const email = emailFor(slug);
      const created = await authAdmin().createUser({
        email,
        password: process.env.E2E_PASSWORD,
        email_confirm: true,
      });
      if (created.error) throw created.error;
      const { id } = created.data.user;
      const has = <K extends keyof NewUser>(key: K, fallback: NewUser[K]) =>
        key in options ? options[key] : fallback;
      const name = has("name", `E2E ${slug}`) ?? null;
      const memberId = buildMemberId(id);
      await db().profile.create({
        data: {
          id,
          email,
          name,
          branch: has("branch", "CSE"),
          year: has("year", 2),
          role: has("role", "Developer"),
          cohort: has("cohort", new Date().getFullYear()),
          headline: has("headline", null),
          bio: has("bio", null),
          links: options.links ?? [],
          resumeUrl: has("resumeUrl", null),
          memberId,
          status: options.status ?? "member",
          isAdmin: options.isAdmin ?? false,
          isOwner: options.isOwner ?? false,
        },
      });
      const context = await browser.newContext();
      await context.addCookies(await sessionCookies(email));
      await addIp(context, ip);
      const user: TestUser = {
        id,
        email,
        name,
        memberId,
        context,
        page: await context.newPage(),
        api: async () => newApi(await context.storageState(), ip),
      };
      made.push(user);
      await refreshCache();
      return user;
    });

    // Runs when the test fails too.
    const problems: unknown[] = [];
    for (const user of made) {
      await user.context.close().catch((error) => problems.push(error));
      const gone = await authAdmin().deleteUser(user.id);
      // A test may have deleted the account itself.
      if (gone.error && gone.error.status !== 404) problems.push(gone.error);
      await db().profile.deleteMany({ where: { id: user.id } }).catch((error) => problems.push(error));
    }
    if (made.length > 0) await refreshCache().catch((error) => problems.push(error));
    if (problems.length > 0) throw new AggregateError(problems, "Throwaway user cleanup failed");
  },
  refreshCache: async ({}, provide) => provide(refreshCache),
  cycle: async ({}, provide) => {
    let changed = false;
    const mark = (action: () => Promise<void>) => async () => {
      changed = true;
      await action();
    };
    await provide({ open: mark(openCycle), close: mark(closeCycle), remove: mark(removeCycle) });
    if (changed) await restoreCycle();
  },
  memberPage: pageFor("member"),
  probationaryPage: pageFor("probationary"),
  pendingPage: pageFor("pending"),
  adminPage: pageFor("admin"),
  ownerPage: pageFor("owner"),
  github: async ({}, provide) => provide(github),
});

export { expect };
