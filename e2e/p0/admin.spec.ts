import { randomUUID } from "node:crypto";
import { addPoints, countRows, db, deleteAllPoints, getProfile, getSavedProfile } from "../db";
import { expect, test } from "../fixtures";
import { expectNoAdminLink, NOT_FOUND, openAdminRow } from "../flows";

test("ADM-001 non-admins get a 404 page", async ({ memberPage, probationaryPage, pendingPage }) => {
  for (const page of [memberPage, probationaryPage, pendingPage]) {
    const response = await page.goto("/admin");
    expect(response?.status()).toBe(404);
    await expect(page.getByText(NOT_FOUND)).toBeVisible();
    // No user data in the response.
    const source = await page.content();
    expect(source).not.toContain("@e2e.test");
    expect(source).not.toContain("Access Control");
  }
});

test("ADM-002 non-admin API calls", async ({ createUser, apiAs }) => {
  const target = await createUser();
  const id = target.id;
  const before = await countRows();
  const profile = await getProfile(id);

  for (const name of ["member", "pending"] as const) {
    const api = await apiAs(name);
    const calls = [
      await api.patch(`/api/admin/members/${id}`, { status: "pending" }),
      await api.delete(`/api/admin/members/${id}`),
      await api.patch(`/api/admin/members/${id}/admin`, { isAdmin: true }),
      await api.post(`/api/admin/members/${id}/points`, { points: 5, reason: "nope" }),
    ];
    expect(calls.map((call) => call.status), name).toEqual([404, 404, 404, 404]);
  }
  expect(await getProfile(id)).toEqual(profile);
  expect(await countRows()).toEqual(before);
});

test("ADM-005 approve", async ({ createUser, adminPage: admin, page: visitor }) => {
  const asMember = await createUser({ status: "pending" });
  const asProbationary = await createUser({ status: "pending" });

  await openAdminRow(admin, "Pending", asMember.email);
  await admin.getByRole("button", { name: "Approve as member" }).click();
  await expect(admin.getByText("Updated.")).toBeVisible();
  expect((await getProfile(asMember.id))?.status).toBe("member");

  await openAdminRow(admin, "Pending", asProbationary.email);
  await admin.getByRole("button", { name: "Approve as probationary" }).click();
  await expect(admin.getByText("Updated.")).toBeVisible();
  expect((await getProfile(asProbationary.id))?.status).toBe("probationary");

  // Rows and counts moved, and stay moved after a reload.
  const count = (status: "pending" | "probationary" | "member") => db().profile.count({ where: { status } });
  await admin.reload();
  await expect(admin.getByRole("button", { name: /^pending/i })).toHaveText(new RegExp(`\\(${await count("pending")}\\)`));
  await expect(admin.getByRole("button", { name: /^members/i })).toHaveText(new RegExp(`\\(${await count("member")}\\)`));
  await openAdminRow(admin, "Members", asMember.email);
  await expect(admin.getByText(asMember.email)).toBeVisible();
  await openAdminRow(admin, "Probationary", asProbationary.email);
  await expect(admin.getByText(asProbationary.email)).toBeVisible();

  // Full access, and a public page.
  await asMember.page.goto("/profile");
  await expect(asMember.page.getByRole("heading", { name: "YOU'RE IN." })).toBeVisible();
  await visitor.goto(`/v/${asMember.memberId}`);
  await expect(visitor.getByText("PUBLIC NODE")).toBeVisible();
  await visitor.goto(`/v/${asProbationary.memberId}`);
  await expect(visitor.getByText("PROBATIONARY NODE")).toBeVisible();
  await visitor.goto("/members");
  await expect(visitor.locator(`a[href="/v/${asMember.memberId}"]`)).toBeVisible();
  await expect(visitor.locator(`a[href="/v/${asProbationary.memberId}"]`)).toBeVisible();
});

test("ADM-007 remove access", async ({ createUser, adminPage: admin, page: visitor, anonymousApi, refreshCache }) => {
  const user = await createUser({ name: "Remove Me Please" });
  await deleteAllPoints();
  await addPoints(user.id, 5);
  await refreshCache();
  await openAdminRow(admin, "Members", user.email);

  // Dismissed: nothing changes.
  const asked = admin.waitForEvent("dialog");
  admin.once("dialog", (dialog) => void dialog.dismiss());
  await admin.getByRole("button", { name: "Remove access" }).click();
  expect((await asked).message()).toBe("Remove access? This moves the user back to Pending.");
  await expect(admin.getByText("Updated.")).toHaveCount(0);
  await expect(admin.getByRole("button", { name: "Remove access" })).toBeVisible();
  expect((await getProfile(user.id))?.status).toBe("member");

  // Accepted: the user goes to Pending.
  admin.once("dialog", (dialog) => void dialog.accept());
  await admin.getByRole("button", { name: "Remove access" }).click();
  await expect(admin.getByText("Updated.")).toBeVisible();
  expect((await getProfile(user.id))?.status).toBe("pending");

  await user.page.goto("/profile");
  await expect(user.page.getByText("Standing By")).toBeVisible();
  await visitor.goto(`/v/${user.memberId}`);
  await expect(visitor.getByText(NOT_FOUND)).toBeVisible();
  await visitor.goto("/members");
  await expect(visitor.getByRole("heading", { name: /^members \(/i })).toBeVisible();
  await expect(visitor.locator(`a[href="/v/${user.memberId}"]`)).toHaveCount(0);
  await visitor.goto("/leaderboard");
  await expect(visitor.locator(`a[href="/v/${user.memberId}"]`)).toHaveCount(0);
  expect((await anonymousApi.get(`/api/membership/${user.memberId}`)).status).toBe(404);
});

test("ADM-009 status API refusals", async ({ createUser, apiAs }) => {
  const target = await createUser({ status: "pending" });
  const api = await apiAs("admin");
  const admin = await getSavedProfile("admin");
  const owner = await getSavedProfile("owner");
  const status = { status: "member" };

  for (const id of [admin.id, owner.id, randomUUID()]) {
    const result = await api.patch(`/api/admin/members/${id}`, status);
    expect(result.status, id).toBe(400);
    expect(result.body.error.message).toBe("This status cannot be changed");
  }
  const invalid = await api.patch("/api/admin/members/abc", status);
  expect(invalid.status).toBe(400);
  expect(invalid.body.error.message).toBe("Invalid route parameters");

  const path = `/api/admin/members/${target.id}`;
  expect((await api.patch(path, { status: "admin" })).status).toBe(422);
  expect((await api.patch(path, { status: "member", extra: true })).status).toBe(422);
  expect((await api.call("PATCH", path, { text: JSON.stringify(status), contentType: "text/plain" })).status).toBe(415);
  expect((await api.patch(path, status, { origin: "https://evil.example" })).status).toBe(403);

  expect((await getProfile(target.id))?.status).toBe("pending");
  expect((await getSavedProfile("admin")).status).toBe("member");
  expect((await getSavedProfile("owner")).status).toBe("member");
});

test("ADM-010 pending admin is locked out", async ({ createUser }) => {
  const pendingAdmin = await createUser({ status: "pending", isAdmin: true });
  const victim = await createUser();
  const before = await getProfile(victim.id);
  const logs = await countRows();

  const { page } = pendingAdmin;
  const response = await page.goto("/admin");
  expect(response?.status()).toBe(404);
  await expect(page.getByText(NOT_FOUND)).toBeVisible();

  const api = await pendingAdmin.api();
  const id = victim.id;
  const calls = [
    await api.patch(`/api/admin/members/${id}`, { status: "pending" }),
    await api.delete(`/api/admin/members/${id}`),
    await api.patch(`/api/admin/members/${id}/admin`, { isAdmin: true }),
    await api.post(`/api/admin/members/${id}/points`, { points: 5, reason: "nope" }),
  ];
  expect(calls.map((call) => call.status)).toEqual([404, 404, 404, 404]);
  await api.dispose();
  expect(await getProfile(id)).toEqual(before);
  expect(await countRows()).toEqual(logs);

  for (const path of ["/", "/members", "/leaderboard", "/apply"]) {
    await page.goto(path);
    await expectNoAdminLink(page);
  }
});

test("ADM-013 delete refusals", async ({ createUser, apiAs, adminPage: admin }) => {
  const member = await createUser();
  const probationary = await createUser({ status: "probationary" });
  const pending = await createUser({ status: "pending" });
  const api = await apiAs("admin");
  const self = await getSavedProfile("admin");
  const owner = await getSavedProfile("owner");

  for (const target of [member, probationary]) {
    const result = await api.delete(`/api/admin/members/${target.id}`);
    expect(result.status).toBe(400);
    expect(result.body.error.message).toBe("Only pending users can be deleted");
  }
  expect((await api.delete(`/api/admin/members/${owner.id}`)).status).toBe(403);
  expect((await api.delete(`/api/admin/members/${self.id}`)).status).toBe(403);
  expect((await api.delete(`/api/admin/members/${randomUUID()}`)).status).toBe(404);
  expect((await api.delete(`/api/admin/members/${pending.id}`, { origin: "https://evil.example" })).status).toBe(403);

  for (const id of [member.id, probationary.id, pending.id, self.id, owner.id]) {
    expect(await getProfile(id), id).not.toBeNull();
  }

  // The button exists on pending rows only.
  await openAdminRow(admin, "Pending", pending.email);
  await expect(admin.getByRole("button", { name: /^delete$/i })).toBeVisible();
  await openAdminRow(admin, "Members", member.email);
  await expect(admin.getByText(member.email)).toBeVisible();
  await expect(admin.getByRole("button", { name: /^delete$/i })).toHaveCount(0);
  await openAdminRow(admin, "Probationary", probationary.email);
  await expect(admin.getByText(probationary.email)).toBeVisible();
  await expect(admin.getByRole("button", { name: /^delete$/i })).toHaveCount(0);
});

test("ADM-020 admin grant refusals", async ({ createUser, apiAs }) => {
  const target = await createUser();
  const otherOwner = await createUser({ isAdmin: true, isOwner: true });
  const plainAdmin = await apiAs("admin");
  const owner = await apiAs("owner");
  const ownerProfile = await getSavedProfile("owner");
  const grant = { isAdmin: true };
  const path = `/api/admin/members/${target.id}/admin`;

  // A non-owner admin.
  expect((await plainAdmin.patch(path, grant)).status).toBe(404);

  // The owner.
  expect((await owner.patch(`/api/admin/members/${ownerProfile.id}/admin`, grant)).status).toBe(400);
  expect((await owner.patch(`/api/admin/members/${otherOwner.id}/admin`, { isAdmin: false })).status).toBe(400);
  expect((await owner.patch(`/api/admin/members/${randomUUID()}/admin`, grant)).status).toBe(404);
  expect((await owner.patch(path, { isAdmin: "true" })).status).toBe(422);
  expect((await owner.patch(path, { isOwner: true })).status).toBe(422);
  expect((await owner.patch(path, grant, { origin: "https://evil.example" })).status).toBe(403);

  expect(await getProfile(target.id)).toMatchObject({ isAdmin: false, isOwner: false });
  expect(await getProfile(otherOwner.id)).toMatchObject({ isAdmin: true, isOwner: true });
});

test("ADM-022 removing access clears admin", async ({ createUser, adminPage: admin }) => {
  const other = await createUser({ isAdmin: true, name: "Other Admin Person" });

  // 1. Remove access.
  await openAdminRow(admin, "Members", other.email);
  await expect(admin.getByText("ADMIN", { exact: true })).toBeVisible();
  admin.once("dialog", (dialog) => void dialog.accept());
  await admin.getByRole("button", { name: "Remove access" }).click();
  await expect(admin.getByText("Updated.")).toBeVisible();
  // The badge goes at once, also on the row's new tab.
  await admin.getByRole("button", { name: /^pending/i }).click();
  await expect(admin.getByText(other.email)).toBeVisible();
  await expect(admin.getByText("ADMIN", { exact: true })).toHaveCount(0);

  // 2. In the database.
  expect(await getProfile(other.id)).toMatchObject({ status: "pending", isAdmin: false });

  // 3. No admin page.
  const denied = await other.page.goto("/admin");
  expect(denied?.status()).toBe(404);

  // 4. Approved again, still not an admin.
  await admin.getByRole("button", { name: "Approve as member" }).click();
  await expect(admin.getByText("Updated.")).toBeVisible();
  expect(await getProfile(other.id)).toMatchObject({ status: "member", isAdmin: false });
  const still = await other.page.goto("/admin");
  expect(still?.status()).toBe(404);
});

test("API-006 tickets are private", async ({ createUser }) => {
  const a = await createUser();
  const b = await createUser();
  const pending = await createUser({ status: "pending" });
  const title = `Ticket from ${a.name}`;
  await db().ticket.create({ data: { userId: pending.id, title: `Ticket from pending ${pending.name}` } });

  const apiA = await a.api();
  const created = await apiA.post("/api/tickets", { title });
  expect(created.status).toBe(200);
  expect(created.body.data.priority).toBe("medium");

  const titles = async (user: typeof a) => {
    const api = await user.api();
    const result = await api.get("/api/tickets");
    await api.dispose();
    expect(result.status).toBe(200);
    return (result.body.data as { title: string }[]).map((ticket) => ticket.title);
  };
  expect(await titles(a)).toEqual([title]);
  expect(await titles(b)).toEqual([]);
  // A pending user lists only their own.
  expect(await titles(pending)).toEqual([`Ticket from pending ${pending.name}`]);
  await apiA.dispose();
});
