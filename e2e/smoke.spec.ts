import { expect, test } from "./fixtures";
import { saveSession } from "./session";

test("a member sees their profile", async ({ memberPage }) => {
  await memberPage.goto("/profile");
  await expect(memberPage.getByRole("heading", { name: "YOU'RE IN." })).toBeVisible();
});

test.describe("sign out", () => {
  // Signing out revokes every session of the member: save a new one for later tests.
  test.afterEach(() => saveSession("member"));

  test("a member signs out and loses access to their profile", async ({ memberPage: page }) => {
    await page.goto("/profile");
    await page.getByRole("button", { name: "profile", exact: true }).click();
    const revoked = page.waitForResponse((response) => response.url().includes("/auth/v1/logout"));
    await page.getByRole("button", { name: "Sign Out" }).click();
    expect((await revoked).ok()).toBe(true);
    // The app sends a signed-out member home, and the profile asks them to log in.
    await expect(page).toHaveURL("/");
    await page.goto("/profile");
    await expect(page).toHaveURL("/login?redirectTo=%2Fprofile");
  });
});
