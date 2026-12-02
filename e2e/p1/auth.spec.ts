import { getProfile } from "../db";
import { expect, test } from "../fixtures";
import { hydrated, openProfileMenu } from "../flows";
import type { Page } from "@playwright/test";

const sessionCookiesOf = async (page: Page) =>
  (await page.context().cookies()).filter((cookie) => cookie.name.startsWith("sb-"));

async function signOut(page: Page) {
  await openProfileMenu(page);
  await page.getByRole("button", { name: "Sign Out" }).click();
  await expect(page).toHaveURL("/");
}

test("AUTH-006 callback without a code", async ({ page }) => {
  await page.goto("/api/auth/callback");
  await expect(page).toHaveURL("/login?error=missing_code");
  expect(await sessionCookiesOf(page)).toEqual([]);
});

test("AUTH-011 back after sign out", async ({ createUser }) => {
  const user = await createUser();
  const { page } = user;
  await page.goto("/profile");
  await signOut(page);

  await page.goBack();
  await expect(page).not.toHaveURL("/");
  // Nothing can be saved after signing out.
  const status = await page.evaluate(async () => {
    const response = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ headline: "After sign out" }),
    });
    return response.status;
  });
  expect(status).toBe(401);
  expect((await getProfile(user.id))?.headline).toBeNull();

  await page.reload();
  await expect(page).toHaveURL((url) => url.pathname === "/login");
  await expect(page.getByRole("button", { name: "Customize" })).toHaveCount(0);
});

test("AUTH-012 sign out with a second tab", async ({ createUser }) => {
  const user = await createUser();
  const first = user.page;
  const second = await user.context.newPage();
  await first.goto("/profile");
  await second.goto("/profile");
  const customize = second.getByRole("button", { name: "Customize" });
  await hydrated(customize);

  await signOut(first);

  await customize.click();
  const drawer = second.getByRole("dialog");
  await drawer.getByLabel("HEADLINE").fill("Saved after sign out");
  await drawer.getByRole("button", { name: "Save node" }).click();
  // The save fails, or the tab returns to login.
  await expect
    .poll(async () => {
      if (new URL(second.url()).pathname === "/login") return true;
      return (await drawer.locator(".profile-foot-note.profile-err").count()) > 0;
    })
    .toBe(true);
  expect((await getProfile(user.id))?.headline).toBeNull();

  // The drawer is dirty, so the browser asks before leaving.
  second.on("dialog", (dialog) => void dialog.accept());
  await second.reload();
  await expect(second).toHaveURL((url) => url.pathname === "/login");
});

test("GEN-009 security headers", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (/content security policy/i.test(message.text())) violations.push(message.text());
  });
  await page.exposeFunction("t30Violation", (text: string) => violations.push(text));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      void (window as unknown as { t30Violation(text: string): void }).t30Violation(
        `${event.violatedDirective} ${event.blockedURI}`,
      );
    });
  });

  const nonces: string[] = [];
  for (const path of ["/", "/login", "/members", "/", "/login", "/members"]) {
    const response = await page.goto(path);
    const headers = response!.headers();
    expect(headers["x-frame-options"], path).toBe("DENY");
    expect(headers["x-content-type-options"], path).toBe("nosniff");
    expect(headers["referrer-policy"], path).toBeTruthy();
    expect(headers["permissions-policy"], path).toBeTruthy();
    expect(headers["strict-transport-security"], path).toBeTruthy();
    expect(headers["x-powered-by"], path).toBeUndefined();
    const nonce = /script-src [^;]*'nonce-([^']+)'/.exec(headers["content-security-policy"] ?? "")?.[1];
    expect(nonce, `${path}: script nonce`).toBeTruthy();
    nonces.push(nonce!);
    // Scripts have run once the page is interactive.
    await hydrated(
      path === "/login"
        ? page.getByRole("button", { name: /CONTINUE WITH GOOGLE/ })
        : page.getByRole("link", { name: "Sign In" }),
    );
  }
  expect(new Set(nonces).size, "a new nonce on each request").toBe(nonces.length);
  expect(violations).toEqual([]);
});

const LOGIN_MESSAGES: [code: string, message: string][] = [
  ["missing_code", "The sign-in link was incomplete. Try again."],
  ["auth_callback", "Google sign-in failed. Try again."],
  ["access_denied", "You cancelled the Google sign-in."],
  ["provider_error", "Google returned an error. Try again later."],
  ["no_session", "We couldn't create your session. Try again."],
  ["profile_init", "We couldn't set up your profile. Try again."],
  ["oauth_start", "Could not start Google sign-in. Try again."],
];

test("AUTH-004 login page", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByText("ESTABLISH SIGNAL")).toBeVisible();
  await expect(page.getByText("One account. One channel. No passwords.")).toBeVisible();
  await expect(page.getByRole("button", { name: "CONTINUE WITH GOOGLE" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Return to transmission/ })).toHaveAttribute("href", "/");
  // No password or email field, and no error message.
  await expect(page.locator("input, textarea")).toHaveCount(0);
  for (const [, message] of [...LOGIN_MESSAGES, ["", "Something went wrong. Try again."]]) {
    await expect(page.getByText(message), message).toHaveCount(0);
  }
});

test("AUTH-005 login error messages", async ({ page }) => {
  for (const [code, message] of LOGIN_MESSAGES) {
    await page.goto(`/login?error=${code}`);
    await expect(page.getByText(message, { exact: true }), code).toBeVisible();
  }

  // Anything else gets the plain message, and the input is not shown.
  const hostile = "<script>x</script>";
  await page.goto(`/login?error=${encodeURIComponent(hostile)}`);
  await expect(page.getByText("Something went wrong. Try again.", { exact: true })).toBeVisible();
  await expect(page.locator("body")).not.toContainText("x</script>");
  expect(await page.content()).not.toContain(hostile);
});

// --- Site-wide, tranche 6 ---

const CHANNELS = [
  ["Members", "OPEN"],
  ["Global L.", "OPEN"],
  ["Hall of Fame", "LOCKED"],
  ["Community", "LOCKED"],
  ["Tech30", "LOCKED"],
  ["Games", "LOCKED"],
  ["Apply", "OPEN"],
] as const;

test("GEN-001 home, logged out", async ({ page }) => {
  await page.goto("/");
  // The headline settles on the live text.
  const headline = page.locator("#headline");
  await expect(headline).toHaveAttribute("data-phase", "live", { timeout: 20_000 });
  await expect(headline).toHaveAttribute("aria-label", "TECH30 IS NOW LIVE");
  await expect(page.getByRole("button", { name: "CONTINUE WITH GOOGLE →" })).toBeVisible();
  await expect(page.getByText("SIGN IN TO ENTER")).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign In" })).toBeVisible();

  const rail = page.getByRole("complementary");
  for (const [name, state] of CHANNELS) {
    const row = rail.locator("li").filter({ has: page.getByText(name, { exact: true }) });
    await expect(row.locator(".t30-rail-state"), name).toHaveText(state);
  }
});

test("GEN-002 home, signed in", async ({ memberPage: page }) => {
  await page.goto("/");
  const enter = page.getByRole("link", { name: "ENTER →" });
  await expect(enter).toBeVisible();
  // The saved member has no Google name, so there is no first name.
  await expect(page.getByText("WELCOME BACK", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /CONTINUE WITH GOOGLE/ })).toHaveCount(0);

  await hydrated(enter);
  await enter.click();
  await expect(page).toHaveURL("/profile");
});

test("GEN-004 locked nav tabs", async ({ memberPage: page }) => {
  await page.goto("/members");
  const locked = page.locator(".t30-nav-tab.t30-locked");
  await expect(locked).toHaveCount(4);
  await hydrated(locked.first());

  for (const label of ["Hall of Fame", "Community", "Tech30", "Games"]) {
    const tab = locked.filter({ hasText: label });
    await tab.hover();
    await expect(tab.locator(".t30-tip"), label).toHaveText("ACCESS LOCKED");
    await expect(tab.locator(".t30-tip"), label).toBeVisible();
    // Forced: a locked tab is never "stable" (its noise effect keeps moving).
    await tab.click({ force: true });
    await expect(page, label).toHaveURL("/members");
    await expect(tab, label).toHaveAttribute("aria-disabled", "true");
  }
});

test("GEN-005 profile menu", async ({ memberPage, adminPage }) => {
  for (const [who, page] of [["member", memberPage], ["admin", adminPage]] as const) {
    await page.goto("/profile");
    await openProfileMenu(page);
    const menu = page.locator(".t30-nav-drop");
    await expect(menu.getByRole("link", { name: /View Credential/ }), who).toBeVisible();
    await expect(menu.getByRole("button", { name: /Settings\s*LOCKED/ }), who).toBeVisible();
    await expect(menu.getByRole("button", { name: /Preferences\s*LOCKED/ }), who).toBeVisible();
    await expect(menu.getByRole("button", { name: /Sign Out/ }), who).toBeVisible();
    await expect(menu.getByRole("link", { name: /^Admin/ }), who).toHaveCount(who === "admin" ? 1 : 0);

    // Locked entries do nothing.
    await menu.getByRole("button", { name: /Settings/ }).click();
    await menu.getByRole("button", { name: /Preferences/ }).click();
    await expect(menu, who).toBeVisible();
    await expect(page, who).toHaveURL("/profile");

    // An outside click closes the menu.
    await page.mouse.click(10, 500);
    await expect(menu, who).toBeHidden();
  }
});
