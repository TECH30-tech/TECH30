import { addPoints, db, deleteAllPoints, getSavedProfile } from "../db";
import { expect, test } from "../fixtures";
import { BRAND_DOMAIN, NOT_FOUND } from "../flows";

test("PUB-001 member public profile", async ({ createUser, page }) => {
  const user = await createUser({
    headline: "Builds compilers",
    bio: "First line of the summary\nSecond line of the summary",
    links: ["https://example.com/one", "https://example.com/two"],
    resumeUrl: "https://drive.google.com/file/d/abc",
  });
  await page.goto(`/v/${user.memberId}`);

  await expect(page).toHaveTitle(`${user.name} // TECH30`);
  await expect(page.getByText("PUBLIC NODE")).toBeVisible();
  await expect(page.locator(".t30-c-name")).toHaveText(user.name!.toUpperCase());
  await expect(page.getByText("Builds compilers")).toBeVisible();
  await expect(page.locator(".t30-c-handle")).toHaveText(`${BRAND_DOMAIN}/v/${user.memberId}`);
  await expect(page.locator(".t30-c-field").filter({ hasText: "BRANCH" })).toContainText("CSE");
  await expect(page.locator(".t30-c-field").filter({ hasText: "YEAR" })).toContainText("2");
  await expect(page.locator(".t30-c-field").filter({ hasText: "ROLE" })).toContainText("Developer");

  const summary = page.getByText("First line of the summary");
  await expect(summary).toContainText("Second line of the summary");
  await expect(summary).toHaveCSS("white-space", "pre-line");

  await expect(page.locator(".t30-resume")).toContainText("Resume");
  await expect(page.locator(".t30-resume")).toContainText("drive.google.com");
  const open = page.getByRole("link", { name: /open resume on drive\.google\.com/i });
  await expect(open).toHaveAttribute("href", "https://drive.google.com/file/d/abc");
  await expect(open).toHaveAttribute("target", "_blank");
  await expect(open).toHaveAttribute("rel", /noopener/);

  for (const link of ["example.com/one", "example.com/two"]) {
    const anchor = page.getByRole("link", { name: link });
    await expect(anchor).toHaveAttribute("href", `https://${link}`);
    await expect(anchor).toHaveAttribute("target", "_blank");
  }
  await expect(page.getByRole("button", { name: "COPY LINK" })).toBeVisible();
  await expect(page.getByText(/MEMBER SINCE \d{4}\.\d{2}\.\d{2}/)).toBeVisible();
  expect(await page.content()).not.toContain(user.email);
});

test("PUB-003 pending is invisible", async ({ createUser, page, adminPage }) => {
  const pending = await createUser({ status: "pending", name: "Hidden Pendingperson" });
  const url = `/v/${pending.memberId}`;
  for (const visitor of [page, pending.page, adminPage]) {
    await visitor.goto(url);
    await expect(visitor.getByText(NOT_FOUND)).toBeVisible();
    // Neither the page nor its title carries the name or the ID.
    const source = await visitor.content();
    expect(source).not.toContain("Pendingperson");
    expect(await visitor.title()).not.toContain("Pendingperson");
  }
});

test("PUB-012 script injection", async ({ createUser, page, refreshCache }) => {
  const payload = "<img src=x onerror=alert(1)>";
  const user = await createUser({ name: payload, headline: payload, bio: payload });
  await deleteAllPoints();
  await addPoints(user.id, 10);
  await refreshCache();

  let dialog: string | null = null;
  page.on("dialog", async (event) => {
    dialog = event.message();
    await event.dismiss();
  });
  await page.goto(`/v/${user.memberId}`);
  await expect(page.locator(".t30-c-name")).toHaveText(payload.toUpperCase());
  await expect(page.getByText(payload, { exact: true }).first()).toBeVisible();
  await expect(page.locator('img[src="x"]')).toHaveCount(0);

  for (const path of ["/members", "/leaderboard"]) {
    await page.goto(path);
    await expect(page.locator(`a[href="/v/${user.memberId}"]`)).toContainText(payload, { ignoreCase: true });
    await expect(page.locator('img[src="x"]')).toHaveCount(0);
  }
  expect(dialog).toBeNull();
});

test("PUB-014 card API", async ({ anonymousApi: api }) => {
  const member = await getSavedProfile("member");
  const probationary = await getSavedProfile("probationary");
  const pending = await getSavedProfile("pending");

  for (const profile of [member, probationary]) {
    const result = await api.get(`/api/membership/${profile.memberId}`);
    expect(result.status).toBe(200);
    expect(Object.keys(result.body.data).sort()).toEqual(
      ["avatar_url", "branch", "communities", "interests", "issued_at", "membership_id", "name", "year"],
    );
    expect(result.body.data.membership_id).toBe(profile.memberId);
    expect(result.body.data.name).toBe(profile.name);
    const raw = JSON.stringify(result.body);
    expect(raw).not.toContain(profile.email);
    expect(raw).not.toContain(profile.id);
  }

  for (const id of [pending.memberId, "T30-ZZZZ-9999"]) {
    const result = await api.get(`/api/membership/${id}`);
    expect(result.status, String(id)).toBe(404);
    expect(result.body.error.message).toBe("Membership card not found");
  }
  expect((await api.get("/api/membership/abc")).status).toBe(400);
});

test("MEM-001 directory", async ({ page, refreshCache }) => {
  await refreshCache();
  const approved = await db().profile.findMany({ where: { status: { in: ["member", "probationary"] } } });
  const members = approved.filter((p) => p.status === "member");
  const probationary = approved.filter((p) => p.status === "probationary");
  const pending = await getSavedProfile("pending");

  await page.goto("/members");
  await expect(page.getByText(`ACTIVE NODES ON THE NETWORK // ${approved.length}`)).toBeVisible();
  const heading = (name: RegExp) => page.getByRole("heading", { name });
  await expect(heading(new RegExp(`^members\\s*\\(${members.length}\\)`, "i"))).toBeVisible();
  await expect(heading(new RegExp(`^probationary\\s*\\(${probationary.length}\\)`, "i"))).toBeVisible();

  // Each heading's own section.
  const membersSection = heading(/^members\s*\(/i).locator("..");
  const probationarySection = heading(/^probationary\s*\(/i).locator("..");
  // Sorted by name; the admin is an ordinary member here.
  const names = (await membersSection.locator('a[href^="/v/"]').allInnerTexts()).map((text) => text.toLowerCase());
  const at = (name: string) => names.findIndex((text) => text.includes(name));
  expect(at("e2e admin")).toBeGreaterThanOrEqual(0);
  expect(at("e2e admin")).toBeLessThan(at("e2e member"));
  expect(at("e2e member")).toBeLessThan(at("e2e owner"));
  await expect(probationarySection.locator('a[href^="/v/"]')).toHaveCount(probationary.length);
  await expect(probationarySection.locator('a[href^="/v/"]').first()).toContainText(/probationary/i);
  await expect(membersSection).not.toContainText(/probationary/i);

  // The pending user, and every email, are absent.
  const source = await page.content();
  expect(source).not.toContain(pending.name!);
  expect(source).not.toContain(pending.memberId!);
  expect(source).not.toContain("@e2e.test");
});

test("LB-005 pending excluded", async ({ createUser, page, apiAs, anonymousApi, refreshCache }) => {
  const high = await createUser({ name: "Lb Highscorer" });
  const low = await createUser({ name: "Lb Lowscorer" });
  await deleteAllPoints();
  await addPoints(high.id, 20);
  await addPoints(low.id, 10);
  await refreshCache();
  const admin = await apiAs("admin");

  const ranked = async () => (await anonymousApi.get("/api/leaderboard")).body.data as { member_id: string; rank: number }[];
  const setStatus = async (id: string, status: string) =>
    expect((await admin.patch(`/api/admin/members/${id}`, { status })).status).toBe(200);

  await page.goto("/leaderboard");
  await expect(page.locator(`a[href="/v/${high.memberId}"]`)).toContainText("#1");
  await expect(page.locator(`a[href="/v/${low.memberId}"]`)).toContainText("#2");

  await setStatus(high.id, "pending");
  await page.reload();
  await expect(page.locator(`a[href="/v/${high.memberId}"]`)).toHaveCount(0);
  // Others' ranks close up.
  await expect(page.locator(`a[href="/v/${low.memberId}"]`)).toContainText("#1");
  const rows = await ranked();
  expect(rows.map((row) => row.member_id)).not.toContain(high.memberId);
  expect(rows.find((row) => row.member_id === low.memberId)?.rank).toBe(1);

  // Restoring access brings the points back.
  await setStatus(high.id, "member");
  await page.reload();
  await expect(page.locator(`a[href="/v/${high.memberId}"]`)).toContainText("#1");
  expect((await ranked()).find((row) => row.member_id === high.memberId)?.rank).toBe(1);
});
