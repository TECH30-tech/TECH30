import { randomUUID } from "node:crypto";
import { countRows, getSavedProfile } from "../db";
import { expect, test } from "../fixtures";

test("AUTH-001 protected pages while logged out", async ({ page }) => {
  for (const path of ["/profile", "/onboarding", "/profile/anything"]) {
    await page.goto(path);
    await expect(page).toHaveURL(`/login?redirectTo=${encodeURIComponent(path)}`);
    // No member data at any point.
    await expect(page.locator("body")).not.toContainText("E2E");
  }
});

test("AUTH-002 apply while logged out", async ({ page }) => {
  await page.goto("/apply");
  await expect(page).toHaveURL("/login?redirectTo=/apply");
});

test("AUTH-007 callback with a forged code", async ({ page }) => {
  await page.goto("/api/auth/callback?code=forged&next=https://evil.example");
  // A relative URL is checked against the base URL: this site, not evil.example.
  await expect(page).toHaveURL("/login?error=auth_callback");
  const session = (await page.context().cookies()).filter((cookie) => cookie.name.startsWith("sb-"));
  expect(session).toEqual([]);
});

test("AUTH-010 sign out", async ({ createUser }) => {
  const { page } = await createUser();
  await page.goto("/profile");
  await page.getByRole("button", { name: "profile", exact: true }).click();
  await page.getByRole("button", { name: "Sign Out" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("link", { name: "Sign In" })).toBeVisible();
  await page.goto("/profile");
  await expect(page).toHaveURL("/login?redirectTo=%2Fprofile");
});

test("AUTH-013 API calls while logged out", async ({ anonymousApi: api }) => {
  const id = randomUUID();
  const before = await countRows();
  const member = await getSavedProfile("member");
  const calls: [string, string][] = [
    ["GET", "/api/profile"],
    ["PATCH", "/api/profile"],
    ["POST", "/api/membership/generate"],
    ["GET", "/api/apply/draft"],
    ["PUT", "/api/apply/draft"],
    ["POST", "/api/apply/repo-check"],
    ["POST", "/api/apply/submit"],
    ["POST", "/api/communities"],
    ["GET", "/api/tickets"],
    ["POST", "/api/tickets"],
    ["PATCH", `/api/admin/members/${id}`],
    ["DELETE", `/api/admin/members/${id}`],
    ["PATCH", `/api/admin/members/${id}/admin`],
    ["POST", `/api/admin/members/${id}/points`],
  ];
  for (const [method, path] of calls) {
    const result = await api.call(method, path, method === "GET" || method === "DELETE" ? {} : { json: {} });
    expect(result.status, `${method} ${path}`).toBe(401);
    expect(result.body?.error?.code, `${method} ${path}`).toBe("unauthorized");
  }
  // Nothing changed.
  expect(await countRows()).toEqual(before);
  expect((await getSavedProfile("member")).updatedAt).toEqual(member.updatedAt);
});
