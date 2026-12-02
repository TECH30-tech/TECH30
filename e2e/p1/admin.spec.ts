import { randomUUID } from "node:crypto";
import { uniqueIp } from "../api";
import { authUserExists, db, getProfile, getSavedProfile } from "../db";
import type { Route } from "@playwright/test";
import { expect, test } from "../fixtures";
import { hydrated, isOnTop, NOT_FOUND, openAdminRow } from "../flows";

const elsewhere = () => ({ headers: { "x-real-ip": uniqueIp() } });

test("ADM-011 delete a pending user", async ({ createUser, adminPage: admin }) => {
  const user = await createUser({ status: "pending", name: "Delete Me Pending" });
  const userApi = await user.api();
  await userApi.put("/api/apply/draft", { parts: "x".repeat(10) });
  await userApi.dispose();
  await db().activityLog.create({ data: { userId: user.id, action: "points_awarded", points: 0 } });

  await openAdminRow(admin, "Pending", user.email);
  await admin.getByRole("button", { name: /^delete$/i }).click();
  const dialog = admin.getByRole("heading", { name: "Delete user" }).locator("..");
  const confirm = dialog.getByRole("button", { name: "Delete", exact: true });

  // 1. A wrong word is refused, with a message the admin can see.
  await dialog.getByPlaceholder("delete").fill("nope");
  await confirm.click();
  const refusal = admin.getByText('Type "delete" to confirm.');
  await expect(refusal).toBeAttached();
  expect.soft(await isOnTop(refusal), "the refusal is not hidden behind the dialog").toBe(true);
  expect(await getProfile(user.id)).not.toBeNull();

  // 2. DELETE removes the account.
  await dialog.getByPlaceholder("delete").fill("DELETE");
  await confirm.click();
  await expect(admin.getByText(`${user.name} deleted.`)).toBeVisible();
  await openAdminRow(admin, "Pending", user.email);
  await expect(admin.getByText("No pending users.")).toBeVisible();
  expect(await getProfile(user.id)).toBeNull();
  expect(await authUserExists(user.id)).toBe(false);
  expect(await db().submission.count({ where: { userId: user.id } })).toBe(0);
  expect(await db().activityLog.count({ where: { userId: user.id } })).toBe(0);
});

// SB-19: a deleted account's open session is not sent to sign in. Not fixed yet.
test.fixme("ADM-012 deleted user's open session", async ({ createUser, apiAs }) => {
  const user = await createUser({ status: "pending" });
  const own = await user.api();
  const admin = await apiAs("admin");
  expect((await admin.delete(`/api/admin/members/${user.id}`)).status).toBe(200);

  // Still signed in, but no access: sent to sign in.
  const { page } = user;
  await page.goto("/profile");
  await expect.soft(page, "/profile").toHaveURL((url) => url.pathname === "/login");
  await page.goto("/apply");
  await expect.soft(page, "/apply").toHaveURL((url) => url.pathname === "/login");

  // Saving through the API recreates nothing.
  const saved = await own.patch("/api/profile", { headline: "Back from the dead" });
  expect(saved.status).toBeGreaterThanOrEqual(400);
  const draft = await own.put("/api/apply/draft", { parts: "x".repeat(10) });
  expect(draft.status).toBeGreaterThanOrEqual(400);
  expect(await getProfile(user.id)).toBeNull();
  expect(await db().submission.count({ where: { userId: user.id } })).toBe(0);
  await own.dispose();
});

test("ADM-015 award validation", async ({ createUser, adminPage: admin }) => {
  const target = await createUser();
  const cases = [
    { name: "0", points: "0", reason: "why", message: "Enter a non-zero number of points." },
    { name: "empty", points: "", reason: "why", message: "Enter a non-zero number of points." },
    { name: "101", points: "101", reason: "why", message: "Points must be between -100 and +100." },
    { name: "-101", points: "-101", reason: "why", message: "Points must be between -100 and +100." },
    { name: "1.5", points: "1.5", reason: "why", message: /whole number/i },
    { name: "empty reason", points: "10", reason: "", message: /Reason is required/ },
  ];

  await openAdminRow(admin, "Members", target.email);
  await hydrated(admin.getByRole("button", { name: "Award points" }));
  for (const { name, points, reason, message } of cases) {
    await admin.getByRole("button", { name: "Award points" }).click();
    const dialog = admin.getByRole("heading", { name: "Award points" }).locator("..");
    await dialog.getByPlaceholder("custom").fill(points);
    await dialog.getByPlaceholder("what the points are for").fill(reason);
    await dialog.getByRole("button", { name: "Confirm" }).click();

    // A message the admin can see, and nothing saved.
    const shown = admin.getByText(message);
    await expect(shown, name).toBeAttached();
    expect.soft(await isOnTop(shown), `${name}: message not hidden behind the dialog`).toBe(true);
    expect(await db().activityLog.count({ where: { userId: target.id } }), name).toBe(0);
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
  }
});

test("ADM-016 points API", async ({ createUser, apiAs }) => {
  const target = await createUser();
  const pending = await createUser({ status: "pending" });
  const api = await apiAs("admin");
  const self = await getSavedProfile("admin");
  const ok = { points: 10, reason: "good work" };
  const url = (id: string) => `/api/admin/members/${id}/points`;

  expect((await api.post(url(pending.id), ok, elsewhere())).status).toBe(400);
  expect((await api.post(url(self.id), ok, elsewhere())).status).toBe(403);
  expect((await api.post(url(randomUUID()), ok, elsewhere())).status).toBe(404);
  for (const body of [
    { points: "10", reason: "r" },
    { points: 1.5, reason: "r" },
    { points: 0, reason: "r" },
    { points: 101, reason: "r" },
    { points: 10, reason: "r".repeat(121) },
    { points: 10, reason: "   " },
  ]) {
    const result = await api.post(url(target.id), body, elsewhere());
    expect(result.status, JSON.stringify(body).slice(0, 60)).toBe(422);
  }
  expect((await api.post(url(target.id), ok, { origin: "https://evil.example", ...elsewhere() })).status).toBe(403);
  expect(await db().activityLog.count({ where: { userId: { in: [target.id, pending.id, self.id] } } })).toBe(0);
});

test("ADM-021 no admin rights for pending users", async ({ createUser, apiAs }) => {
  const pending = await createUser({ status: "pending" });
  const owner = await apiAs("owner");
  const result = await owner.patch(`/api/admin/members/${pending.id}/admin`, { isAdmin: true });
  expect(result.status).toBeGreaterThanOrEqual(400);
  expect((await getProfile(pending.id))?.isAdmin).toBe(false);
});


/** Buttons that change a user: status, admin rights, points or deletion. */
const ACTIONS = /^(make |revoke |remove access|approve |award points|delete)/i;

test("ADM-003 page contents", async ({ createUser, adminPage: admin }) => {
  const pending = await createUser({ status: "pending" });
  const probationary = await createUser({ status: "probationary" });
  const member = await createUser();
  const count = (status: "pending" | "probationary" | "member") => db().profile.count({ where: { status } });

  await admin.goto("/admin");
  await expect(admin.getByRole("heading", { name: "Access Control" })).toBeVisible();
  const tabs = [
    { label: "Pending", status: "pending", user: pending },
    { label: "Probationary", status: "probationary", user: probationary },
    { label: "Members", status: "member", user: member },
  ] as const;
  for (const { label, status } of tabs) {
    await expect(admin.getByRole("button", { name: new RegExp(`^${label}`, "i") }), label).toHaveText(
      new RegExp(`${label}\\s*\\(${await count(status)}\\)`, "i"),
    );
  }
  // Pending is the default tab.
  await expect(admin.getByText(pending.email)).toBeVisible();
  await expect(admin.getByText(member.email)).toHaveCount(0);
  await expect(admin.getByText(probationary.email)).toHaveCount(0);

  for (const { label, user } of tabs) {
    await openAdminRow(admin, label, user.email);
    await expect(admin.getByText(user.name!, { exact: true }), label).toBeVisible();
    await expect(admin.getByText(`${user.email} · ${user.memberId}`), label).toBeVisible();
    await expect(admin.getByRole("button", { name: "Make admin" }), label).toHaveCount(0);
  }
  // No "Make admin" anywhere for a non-owner.
  for (const { label } of tabs) {
    await openAdminRow(admin, label, "");
    await expect(admin.getByRole("button", { name: /admin$/i }), label).toHaveCount(0);
  }

  await openAdminRow(admin, "Members", "admin@e2e.test");
  await expect(admin.getByText("YOU", { exact: true })).toBeVisible();
  await expect(admin.getByRole("button", { name: ACTIONS })).toHaveCount(0);

  await openAdminRow(admin, "Members", "owner@e2e.test");
  await expect(admin.getByText("OWNER", { exact: true })).toBeVisible();
  await expect(admin.getByText("PROTECTED", { exact: true })).toBeVisible();
  await expect(admin.getByRole("button", { name: /^(make |remove access|delete)/i })).toHaveCount(0);
});

test("ADM-006 promote and demote", async ({ createUser, adminPage: admin, page }) => {
  const user = await createUser({ status: "probationary" });
  const section = (name: RegExp) =>
    page.getByRole("heading", { name }).locator("..").locator(`a[href="/v/${user.memberId}"]`);

  for (const { from, button, status } of [
    { from: "Probationary", button: "Make member", status: "member" },
    { from: "Members", button: "Make probationary", status: "probationary" },
  ] as const) {
    await openAdminRow(admin, from, user.email);
    await admin.getByRole("button", { name: button }).click();
    await expect(admin.getByText("Updated.")).toBeVisible();

    await user.page.goto("/profile");
    await expect(user.page.locator(".profile-status-value"), status).toHaveText(status.toUpperCase());
    await page.goto(`/v/${user.memberId}`);
    await expect(
      page.getByText(status === "member" ? "PUBLIC NODE" : "PROBATIONARY NODE"),
      status,
    ).toBeVisible();
    await page.goto("/members");
    await expect(section(/^members \(/i), status).toHaveCount(status === "member" ? 1 : 0);
    await expect(section(/^probationary \(/i), status).toHaveCount(status === "probationary" ? 1 : 0);
  }
});

test("ADM-019 owner grants and revokes admin", async ({ createUser, ownerPage: owner }) => {
  const target = await createUser();
  const otherOwner = await createUser({ isAdmin: true, isOwner: true });
  const pending = await createUser({ status: "pending" });
  const grant = owner.getByRole("button", { name: "Make admin" });
  const revoke = owner.getByRole("button", { name: "Revoke admin" });

  await openAdminRow(owner, "Members", target.email);
  await grant.click();
  await expect(owner.getByText("Admin granted.")).toBeVisible();
  await target.page.goto("/admin");
  await expect(target.page.getByRole("heading", { name: "Access Control" })).toBeVisible();

  // Dismissing the prompt changes nothing.
  let asked = false;
  owner.once("dialog", (dialog) => {
    asked = true;
    void dialog.dismiss();
  });
  await revoke.click();
  expect(asked).toBe(true);
  await expect(revoke).toBeEnabled();
  expect((await getProfile(target.id))?.isAdmin).toBe(true);

  owner.once("dialog", (dialog) => void dialog.accept());
  await revoke.click();
  await expect(owner.getByText("Admin revoked.")).toBeVisible();
  const response = await target.page.reload();
  expect(response?.status()).toBe(404);
  await expect(target.page.getByText(NOT_FOUND)).toBeVisible();

  // No button on self, other owners or pending users.
  for (const [tab, email] of [
    ["Members", "owner@e2e.test"],
    ["Members", otherOwner.email],
    ["Pending", pending.email],
  ] as const) {
    await openAdminRow(owner, tab, email);
    await expect(owner.getByText(new RegExp(email.replace(/\./g, "\\.")))).toBeVisible();
    await expect(grant.or(revoke), email).toHaveCount(0);
  }
});

test("ADM-023 only the owner grants or revokes admin", async ({ createUser, apiAs }) => {
  const plain = await createUser();
  const otherAdmin = await createUser({ isAdmin: true });
  const nonOwner = await apiAs("admin");

  for (const [action, target, isAdmin] of [
    ["grant", plain, true],
    ["revoke", otherAdmin, false],
  ] as const) {
    const before = await getProfile(target.id);
    const result = await nonOwner.patch(`/api/admin/members/${target.id}/admin`, { isAdmin });
    // 404, not 403: admin routes do not say that they exist.
    expect.soft(result.status, action).toBe(404);
    expect.soft(await getProfile(target.id), action).toEqual(before);
  }
});

// --- Tranche 5 ---

test("ADM-004 search", async ({ createUser, adminPage: admin }) => {
  const tag = crypto.randomUUID().slice(0, 8);
  const users = {
    Pending: await createUser({ status: "pending", name: `Searchy Pending ${tag}` }),
    Probationary: await createUser({ status: "probationary", name: `Searchy Probation ${tag}` }),
    Members: await createUser({ name: `Searchy Member ${tag}` }),
  } as const;

  for (const [tab, user] of Object.entries(users) as [keyof typeof users, (typeof users)[keyof typeof users]][]) {
    // By name, by email and by member ID, in a different case each time.
    for (const [by, term] of [
      ["name", user.name!.toUpperCase()],
      ["email", user.email.toUpperCase()],
      ["member ID", user.memberId.toLowerCase()],
    ] as const) {
      await openAdminRow(admin, tab, term);
      await expect(admin.getByText(`${user.email} · ${user.memberId}`), `${tab} by ${by}`).toBeVisible();
      await expect(admin.getByText(/^No .* users\.$/), `${tab} by ${by}`).toHaveCount(0);
    }

    // The other tabs' users are not found here.
    for (const [other, stranger] of Object.entries(users)) {
      if (other === tab) continue;
      await openAdminRow(admin, tab, stranger.email);
      await expect(admin.getByText(`No ${tab.toLowerCase()} users.`), `${tab}: ${other}'s user`).toBeVisible();
    }

    // Nonsense.
    await openAdminRow(admin, tab, `zzz-no-such-user-${tag}`);
    await expect(admin.getByText(`No ${tab.toLowerCase()} users.`), tab).toBeVisible();
  }
});

test("ADM-008 failed update", async ({ createUser, adminPage: admin }) => {
  const pending = await createUser({ status: "pending", name: "Failing Approve" });
  const helper = await createUser({ isAdmin: true, name: "Failing Remove" });
  const isPatch = (route: Route) => route.request().method() === "PATCH";
  const fail = (route: Route) => (isPatch(route) ? route.abort("failed") : route.fallback());
  const refuse = (route: Route) =>
    isPatch(route)
      ? route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ data: null, error: { code: "internal_error", message: "The update was refused." } }),
        })
      : route.fallback();
  // Not the route announcer, which is also an alert.
  const alert = admin.locator("main").getByRole("alert");

  // 1. A pending user is approved while the network is down.
  await openAdminRow(admin, "Pending", pending.email);
  await hydrated(admin.getByRole("button", { name: "Approve as member" }));
  await admin.route("**/api/admin/members/*", fail);
  await admin.getByRole("button", { name: "Approve as member" }).click();
  await expect(alert).toBeVisible();
  // The row is back where it was, and nothing changed.
  await expect(admin.getByText(`${pending.email} · ${pending.memberId}`)).toBeVisible();
  await expect(admin.getByRole("button", { name: "Approve as member" })).toBeVisible();
  expect((await getProfile(pending.id))?.status).toBe("pending");
  await admin.unroute("**/api/admin/members/*", fail);

  // 2. An admin's access is removed, and the server refuses: back in Members, still ADMIN.
  await openAdminRow(admin, "Members", helper.email);
  await hydrated(admin.getByRole("button", { name: "Remove access" }));
  await admin.route("**/api/admin/members/*", refuse);
  admin.once("dialog", (dialog) => void dialog.accept());
  await admin.getByRole("button", { name: "Remove access" }).click();
  await expect(admin.getByText("The update was refused.")).toBeVisible();
  await expect(admin.getByText(`${helper.email} · ${helper.memberId}`)).toBeVisible();
  await expect(admin.getByText("ADMIN", { exact: true })).toBeVisible();
  await expect(admin.getByRole("button", { name: "Remove access" })).toBeVisible();
  expect(await getProfile(helper.id)).toMatchObject({ status: "member", isAdmin: true });
  await admin.unroute("**/api/admin/members/*", refuse);

  // After a reload the stored state agrees.
  await openAdminRow(admin, "Members", helper.email);
  await expect(admin.getByText("ADMIN", { exact: true })).toBeVisible();
});

test("ADM-014 award points", async ({ createUser, adminPage: admin, page }) => {
  const tag = crypto.randomUUID().slice(0, 6);
  const target = await createUser({ name: `Award Target ${tag}` });
  const reason = `Reviewed a pull request ${tag}`;
  const onBoard = page.locator(`a.t30-leaderboard-row[href="/v/${target.memberId}"]`);
  // The board is cached for up to 60 s: read it first, so the award has to refresh it.
  await page.goto("/leaderboard");
  await expect(page.getByRole("heading", { name: "Leaderboard" })).toBeVisible();
  await expect(onBoard).toHaveCount(0);

  await openAdminRow(admin, "Members", target.email);
  await hydrated(admin.getByRole("button", { name: "Award points" }));
  await admin.getByRole("button", { name: "Award points" }).click();
  const dialog = admin.getByRole("heading", { name: "Award points" }).locator("..");
  const custom = dialog.getByPlaceholder("custom");

  // The default is 10; each preset fills the field.
  await expect(custom).toHaveValue("10");
  for (const preset of ["+5", "+10", "+25", "-5"]) {
    await dialog.getByRole("button", { name: preset, exact: true }).click();
    await expect(custom, preset).toHaveValue(String(Number(preset)));
  }
  await dialog.getByRole("button", { name: "+10", exact: true }).click();
  await dialog.getByPlaceholder("what the points are for").fill(reason);
  await dialog.getByRole("button", { name: "Confirm" }).click();

  await expect(admin.getByText(`Awarded +10 to ${target.name}.`)).toBeVisible();
  await expect(dialog).toBeHidden();
  // Recent awards: points, name, reason, who awarded it, and a date.
  const award = admin.getByText(reason).locator("xpath=ancestor::div[contains(@style,'border')][1]");
  await expect(award).toContainText("+10");
  await expect(award).toContainText(target.name!);
  await expect(award).toContainText("by E2E admin");
  await expect(award).toContainText(/\d/);
  expect(await db().activityLog.count({ where: { userId: target.id, points: 10, action: "points_awarded" } })).toBe(1);

  // The leaderboard shows it on the next load.
  await page.goto("/leaderboard");
  await expect(onBoard).toBeVisible();
});
