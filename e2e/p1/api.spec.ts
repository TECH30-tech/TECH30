import { randomUUID } from "node:crypto";
import { uniqueIp } from "../api";
import { addCommunity, db } from "../db";
import { expect, test } from "../fixtures";

const elsewhere = (extra: object = {}) => ({ headers: { "x-real-ip": uniqueIp() }, ...extra });

test("API-003 generate card refusals", async ({ createUser }) => {
  const pending = await createUser({ status: "pending" });
  const member = await createUser();
  const pendingApi = await pending.api();
  const memberApi = await member.api();

  expect((await pendingApi.post("/api/membership/generate")).status).toBe(403);
  const foreign = await memberApi.post("/api/membership/generate", undefined, { origin: "https://evil.example" });
  expect(foreign.status).toBe(403);
  expect(foreign.body.error.message).toBe("Cross-origin request rejected");
  await pendingApi.dispose();
  await memberApi.dispose();
});

test("API-005 join community", async ({ createUser }) => {
  const active = await addCommunity("E2E join active");
  const inactive = await addCommunity("E2E join inactive", false);
  try {
    const member = await createUser();
    const pending = await createUser({ status: "pending" });
    const api = await member.api();
    const pendingApi = await pending.api();

    // Twice: joined both times, one membership.
    for (let i = 0; i < 2; i++) {
      const joined = await api.post("/api/communities", { community_id: active.id });
      expect(joined.status).toBe(200);
      expect(joined.body.data.joined).toBe(true);
    }
    expect(await db().communityMember.count({ where: { userId: member.id } })).toBe(1);

    expect((await pendingApi.post("/api/communities", { community_id: active.id })).status).toBe(403);
    expect((await api.post("/api/communities", { community_id: inactive.id })).status).toBe(400);
    expect((await api.post("/api/communities", { community_id: randomUUID() })).status).toBe(400);
    expect((await api.post("/api/communities", { community_id: "not-a-uuid" })).status).toBe(422);
    expect((await api.post("/api/communities", { community_id: active.id, extra: 1 })).status).toBe(422);
    expect((await api.post("/api/communities", { community_id: active.id }, { origin: "https://evil.example" })).status).toBe(403);
    expect(await db().communityMember.count({ where: { userId: pending.id } })).toBe(0);
    await api.dispose();
    await pendingApi.dispose();
  } finally {
    await db().community.deleteMany({ where: { id: { in: [active.id, inactive.id] } } });
  }
});

test("API-007 ticket validation", async ({ createUser }) => {
  const inactive = await addCommunity("E2E ticket inactive", false);
  try {
    const pending = await createUser({ status: "pending" });
    const member = await createUser();
    const pendingApi = await pending.api();
    const api = await member.api();
    const title = "A valid ticket title";

    expect((await pendingApi.post("/api/tickets", { title }, elsewhere())).status).toBe(403);
    for (const body of [
      { title: "abcd" },
      { title: "t".repeat(201) },
      { title, description: "d".repeat(2001) },
      { title, priority: "urgent" },
      { title, extra: true },
    ]) {
      const result = await api.post("/api/tickets", body, elsewhere());
      expect(result.status, JSON.stringify(body).slice(0, 50)).toBe(422);
    }
    expect((await api.post("/api/tickets", { title, community_id: inactive.id }, elsewhere())).status).toBe(400);
    expect((await api.post("/api/tickets", { title }, elsewhere({ origin: "https://evil.example" }))).status).toBe(403);

    // Nothing was created, and the default priority is medium.
    expect(await db().ticket.count({ where: { userId: { in: [member.id, pending.id] } } })).toBe(0);
    const created = await api.post("/api/tickets", { title }, elsewhere());
    expect(created.status).toBe(200);
    expect(created.body.data.priority).toBe("medium");
    await pendingApi.dispose();
    await api.dispose();
  } finally {
    await db().community.deleteMany({ where: { id: inactive.id } });
  }
});
