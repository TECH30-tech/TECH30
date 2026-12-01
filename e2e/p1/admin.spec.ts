import { randomUUID } from "node:crypto";
import { uniqueIp } from "../api";
import { authUserExists, db, getProfile, getSavedProfile } from "../db";
import { expect, test } from "../fixtures";
import { hydrated, isOnTop, openAdminRow } from "../flows";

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

