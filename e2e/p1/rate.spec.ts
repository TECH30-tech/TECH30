// Rate limits. Every limit is an in-memory bucket on the dev server, keyed by method, path and
// address (`x-real-ip`), or by account. The buckets cannot be reset from here, so nothing is shared:
// each test sends from its own address (`uniqueIp()`) and uses its own throwaway users. Nothing
// here uses a saved user or the test's default address, so no other test can find a bucket empty.
// Waiting for a bucket to refill uses the Retry-After header, never a fixed sleep.
import { uniqueIp, type ApiResult } from "../api";
import { getSubmission } from "../db";
import { expect, test } from "../fixtures";
import { fillAnswers, hydrated, linkGitHub, PARTS, verifyRepo } from "../flows";

// Own describe, run in order: a failure never leaves a half-used bucket for the next test to find.
test.describe.configure({ mode: "serial", timeout: 240_000 });

const ENV_RPM = Number(process.env.RATE_LIMIT_RPM ?? 60);
const UUID = "00000000-0000-4000-8000-000000000001";

/**
 * Sends until a request is refused. Returns how many went through and the refusal.
 * `rpm` is the refill rate: the burst plus what refills while sending is the most that can pass.
 */
async function exhaust(send: () => Promise<ApiResult>, burst: number, rpm: number, concurrency = 1) {
  const started = Date.now();
  let allowed = 0;
  let sent = 0;
  let refusal: ApiResult | undefined;
  while (!refusal && sent < burst * 2 + 200) {
    const batch = await Promise.all(Array.from({ length: concurrency }, send));
    sent += batch.length;
    for (const result of batch) {
      if (result.status === 429) refusal ??= result;
      else if (!refusal) allowed += 1;
    }
  }
  const elapsed = Date.now() - started;
  // At least the burst gets through. A little more can: the bucket refills while we send.
  expect(refusal, "a request was refused").toBeDefined();
  expect(allowed).toBeGreaterThanOrEqual(burst);
  expect(allowed).toBeLessThanOrEqual(burst + Math.ceil((rpm * elapsed) / 60_000) + concurrency + 2);
  expect(refusal!.body.error.code).toBe("rate_limited");
  expect(Number(refusal!.headers["retry-after"])).toBeGreaterThanOrEqual(1);
  return { allowed, refusal: refusal!, elapsed };
}

const rows: {
  name: string;
  method: "GET" | "PUT" | "PATCH" | "POST" | "DELETE";
  path: (i: number) => string;
  burst: number;
  rpm: number;
  body?: unknown;
}[] = [
  { name: "GET /api/health", method: "GET", path: () => "/api/health", burst: 20, rpm: 60 },
  { name: "GET /api/leaderboard", method: "GET", path: () => "/api/leaderboard", burst: ENV_RPM, rpm: ENV_RPM },
  { name: "GET /api/profile", method: "GET", path: () => "/api/profile", burst: ENV_RPM, rpm: ENV_RPM },
  { name: "GET /api/communities", method: "GET", path: () => "/api/communities", burst: ENV_RPM, rpm: ENV_RPM },
  { name: "GET /api/tickets", method: "GET", path: () => "/api/tickets", burst: ENV_RPM, rpm: ENV_RPM },
  { name: "PATCH /api/profile", method: "PATCH", path: () => "/api/profile", burst: 20, rpm: 20, body: {} },
  // Every ID shares one bucket.
  {
    name: "GET /api/membership/<id>",
    method: "GET",
    path: (i) => `/api/membership/T30-AAAA-${String(1000 + (i % 9000))}`,
    burst: 120,
    rpm: 120,
  },
  { name: "POST /api/membership/generate", method: "POST", path: () => "/api/membership/generate", burst: 5, rpm: 5, body: {} },
  { name: "POST /api/communities", method: "POST", path: () => "/api/communities", burst: 30, rpm: 30, body: {} },
  { name: "POST /api/tickets", method: "POST", path: () => "/api/tickets", burst: 10, rpm: 10, body: {} },
  { name: "PATCH /api/admin/members/<id>", method: "PATCH", path: () => `/api/admin/members/${UUID}`, burst: 10, rpm: 30, body: {} },
  { name: "DELETE /api/admin/members/<id>", method: "DELETE", path: () => `/api/admin/members/${UUID}`, burst: 10, rpm: 30 },
  { name: "PATCH /api/admin/members/<id>/admin", method: "PATCH", path: () => `/api/admin/members/${UUID}/admin`, burst: 10, rpm: 30, body: {} },
  { name: "POST /api/admin/members/<id>/points", method: "POST", path: () => `/api/admin/members/${UUID}/points`, burst: 10, rpm: 30, body: {} },
  { name: "GET /api/apply/draft", method: "GET", path: () => "/api/apply/draft", burst: 120, rpm: 240 },
  { name: "PUT /api/apply/draft (logged out)", method: "PUT", path: () => "/api/apply/draft", burst: 120, rpm: 240, body: {} },
  { name: "POST /api/apply/repo-check (logged out)", method: "POST", path: () => "/api/apply/repo-check", burst: 60, rpm: 120, body: {} },
  { name: "POST /api/apply/submit (logged out)", method: "POST", path: () => "/api/apply/submit", burst: 30, rpm: 60, body: {} },
];

for (const row of rows) {
  test(`RATE-001 ${row.name}`, async ({ anonymousApi: api }) => {
    // The limit is checked before the login, so a logged-out caller counts the same.
    const headers = { "x-real-ip": uniqueIp() };
    let i = 0;
    const send = () => api.call(row.method, row.path(i++), { json: row.body, headers });
    const { refusal } = await exhaust(send, row.burst, row.rpm, row.burst > 200 ? 20 : 1);
    expect(refusal.status).toBe(429);
    // A different address is not affected.
    const other = await api.call(row.method, row.path(0), { json: row.body, headers: { "x-real-ip": uniqueIp() } });
    expect(other.status).not.toBe(429);
  });
}

test("RATE-002 recovery and isolation", async ({ anonymousApi: api }) => {
  const headers = { "x-real-ip": uniqueIp() };
  const health = () => api.get("/api/health", { headers });
  const { refusal } = await exhaust(health, 20, 60);

  // Still refused straight away; other endpoints and other addresses were never blocked.
  expect((await health()).status).toBe(429);
  expect((await api.get("/api/leaderboard", { headers })).status).toBe(200);
  expect((await api.get("/api/health", { headers: { "x-real-ip": uniqueIp() } })).status).toBe(200);

  // After Retry-After it works again.
  const wait = Number(refusal.headers["retry-after"]);
  await expect.poll(async () => (await health()).status, { timeout: (wait + 10) * 1000 }).toBe(200);
});

test("RATE-003 auth callback", async ({ anonymousApi: api }) => {
  const headers = { "x-real-ip": uniqueIp() };
  const results: ApiResult[] = [];
  for (let i = 0; i < 11; i++) results.push(await api.get("/api/auth/callback", { headers }));

  // Ten pass (a redirect to the login page); the 11th is refused.
  expect(results.slice(0, 10).map((r) => r.status)).not.toContain(429);
  const last = results[10];
  expect(last.status).toBe(429);
  expect(last.body.error.message).toBe("Too many callback attempts");
  expect(Number(last.headers["retry-after"])).toBeGreaterThanOrEqual(1);
});

test("RATE-006 limits in the UI: draft", async ({ createUser }) => {
  const user = await createUser();
  const { page } = user;
  await page.goto("/apply");
  const parts = page.getByLabel("YOUR PARTS");
  await hydrated(parts);
  const api = await user.api();

  // Type, and empty the account's draft bucket (10, then one every 2 s) before the save fires.
  await parts.fill(PARTS);
  const drain = await Promise.all(
    Array.from({ length: 14 }, (_, i) =>
      // Too long, so it is refused after the limit is counted and writes nothing (a write would change the draft's version).
      api.put("/api/apply/draft", { parts: "x".repeat(401 + i) }, { headers: { "x-real-ip": uniqueIp() } }),
    ),
  );
  expect(drain.filter((r) => r.status === 429).length).toBeGreaterThan(0);

  await expect(page.getByText("NOT SAVED // RETRYING")).toBeVisible();
  await expect(parts).toHaveValue(PARTS);
  // It recovers by itself, with nothing lost.
  await expect(page.getByText(/DRAFT SAVED \d\d:\d\d/)).toBeVisible({ timeout: 20_000 });
  expect((await getSubmission(user.id))?.parts).toBe(PARTS);
  await api.dispose();
});

test("RATE-006 limits in the UI: repo check", async ({ createUser, github }) => {
  const user = await createUser();
  const { page } = user;
  await linkGitHub(page, github);
  const repo = await github.repo("verified");
  const api = await user.api();
  const answers = await Promise.all(
    Array.from({ length: 8 }, () =>
      api.post("/api/apply/repo-check", { repo_url: repo }, { headers: { "x-real-ip": uniqueIp() } }),
    ),
  );
  expect(answers.filter((r) => r.status === 429).length).toBeGreaterThan(0);

  const input = page.getByLabel("GITHUB URL");
  await hydrated(input);
  await input.fill(repo);
  await expect(page.getByText("Waiting: too many checks in a row.")).toBeVisible();
  // It asks again by itself and verifies.
  await expect(page.getByText("VERIFIED", { exact: true })).toBeVisible({ timeout: 40_000 });
  await api.dispose();
});

test("RATE-006 limits in the UI: submit", async ({ createUser, github }) => {
  const user = await createUser();
  const { page } = user;
  await linkGitHub(page, github);
  await verifyRepo(page, await github.repo("verified"));
  await fillAnswers(page);
  await expect(page.getByText(/DRAFT SAVED/)).toBeVisible();
  const api = await user.api();
  // Three submits are allowed, then one every 12 s. The empty body is refused after the limit check.
  for (let i = 0; i < 3; i++) await api.post("/api/apply/submit", {}, { headers: { "x-real-ip": uniqueIp() } });

  await page.getByRole("button", { name: "SUBMIT →" }).click();
  const confirm = page.getByRole("button", { name: "CONFIRM · FINAL" });
  await expect(confirm).toBeVisible();
  await expect(async () => {
    if (await confirm.isVisible()) await confirm.click({ timeout: 1000 });
    await expect(page.locator(".apply-error")).toHaveText("Too many requests. Try again shortly.", { timeout: 1000 });
  }).toPass();

  // Nothing is lost and nothing is submitted.
  await expect(page.getByLabel("YOUR PARTS")).not.toHaveValue("");
  await expect(page.getByRole("button", { name: "SUBMIT →" })).toBeVisible();
  expect((await getSubmission(user.id))?.status).toBe("draft");
  await api.dispose();
});

test("RATE-006 limits in the UI: profile save", async ({ createUser, ip }) => {
  const user = await createUser();
  const { page } = user;
  // The page's own address header is not added in this suite (see the fixture's origin check), so
  // give the save this test's address, the one the API client below uses.
  await page.route("**/api/profile", (route) =>
    route.request().method() === "PATCH"
      ? route.continue({ headers: { ...route.request().headers(), "x-real-ip": ip } })
      : route.fallback(),
  );
  await page.goto("/profile");
  const customize = page.getByRole("button", { name: "Customize" });
  await hydrated(customize);
  await customize.click();
  const drawer = page.getByRole("dialog", { name: "// EDITING NODE" });
  await expect(drawer.getByLabel("NAME", { exact: true })).toBeFocused();
  await drawer.getByLabel("HEADLINE").fill("Kept through the limit");

  // The page and this API client share one address: empty its bucket (20, then one every 3 s).
  const api = await user.api();
  const drain = await Promise.all(Array.from({ length: 24 }, () => api.patch("/api/profile", {})));
  expect(drain.filter((r) => r.status === 429).length).toBeGreaterThan(0);

  await drawer.getByRole("button", { name: "Save node" }).click();
  await expect(drawer.locator(".profile-foot-note.profile-err")).toHaveText(/Too many requests/);
  await expect(drawer.getByLabel("HEADLINE")).toHaveValue("Kept through the limit");
  await api.dispose();
});

test("RATE-007 GitHub link limits", async ({ createUser }) => {
  const notice = "Too many attempts. Try again shortly.";
  for (const path of ["/api/github/link", "/api/github/callback?code=x&state=y"]) {
    const user = await createUser();
    const api = await user.api();
    // Five go through (each redirects), the sixth lands on /apply with the notice.
    for (let i = 0; i < 5; i++) {
      const result = await api.get(path);
      expect([302, 307], `${path} #${i + 1}`).toContain(result.status);
    }
    await user.page.goto(path);
    await expect(user.page, path).toHaveURL("/apply");
    await expect(user.page.getByText(notice), path).toBeVisible();
    await api.dispose();
  }
});
