import { randomUUID } from "node:crypto";
import { uniqueIp } from "../api";
import { addCommunity, addCommunityMember, db, getProfile } from "../db";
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

test("API-002 generate card", async ({ createUser }) => {
  for (const status of ["member", "probationary"] as const) {
    const user = await createUser({ status });
    const api = await user.api();
    for (let i = 0; i < 2; i++) {
      const card = await api.post("/api/membership/generate", undefined, elsewhere());
      expect(card.status, status).toBe(200);
      expect(card.body.data.membership_id, status).toBe(user.memberId);
    }
    expect((await getProfile(user.id))?.memberId).toBe(user.memberId);
    await api.dispose();
  }
});

test("API-004 list communities", async ({ createUser, anonymousApi }) => {
  // Made out of order, so that the order comes from the app.
  const second = await addCommunity("E2E list b");
  const first = await addCommunity("E2E list a");
  const inactive = await addCommunity("E2E list inactive", false);
  try {
    const user = await createUser();
    await addCommunityMember(user.id, second.id);
    const api = await user.api();
    const mine = [first.id, second.id, inactive.id];

    for (const [caller, client, joined] of [
      ["logged out", anonymousApi, []],
      ["member", api, [second.id]],
    ] as const) {
      const result = await client.get("/api/communities");
      expect(result.status, caller).toBe(200);
      const list: { id: string; name: string; is_member: boolean; is_active: boolean }[] = result.body.data;
      expect(list.filter((c) => mine.includes(c.id)).map((c) => c.id), caller).toEqual([first.id, second.id]);
      const names = list.map((c) => c.name);
      expect(names, caller).toEqual([...names].sort((a, b) => a.localeCompare(b)));
      expect(list.every((c) => c.is_active), caller).toBe(true);
      expect(list.filter((c) => c.is_member).map((c) => c.id), caller).toEqual(joined);
    }
    await api.dispose();
  } finally {
    await db().community.deleteMany({ where: { id: { in: [first.id, second.id, inactive.id] } } });
  }
});

test("API-001 health", async ({ anonymousApi: api }) => {
  const result = await api.get("/api/health");
  expect(result.status).toBe(200);
  expect(result.body.data).toEqual({ status: "ok" });
  // With the database down it answers 500 without detail. That half needs the database stopped by hand.
});
