import { addCommunity, addCommunityScore, addMembers, addPoints, db, deleteAllPoints } from "../db";
import { expect, test } from "../fixtures";
import { hydrated, NOT_FOUND, openAdminRow } from "../flows";

/** Throwaway members with no account; removed afterwards, also when the test fails. */
async function withBulk(
  refreshCache: () => Promise<void>,
  counts: { member: number; probationary: number },
  run: () => Promise<void>,
) {
  const ids = [...(await addMembers(counts.member)), ...(await addMembers(counts.probationary, "probationary"))];
  try {
    await refreshCache();
    await run();
  } finally {
    await db().profile.deleteMany({ where: { id: { in: ids } } });
    await refreshCache();
  }
}

test("PUB-008 long profile is fully readable", async ({ createUser, page }) => {
  const bio = Array.from({ length: 12 }, (_, i) => `Line ${i + 1} ${"summary text ".repeat(4)}`.slice(0, 49)).join("\n").slice(0, 600);
  const user = await createUser({
    bio,
    resumeUrl: "https://drive.google.com/file/d/abc",
    links: [1, 2, 3].map((n) => `https://example.com/${n}/${"long-path-".repeat(15)}`),
  });
  await db().profile.update({ where: { id: user.id }, data: { avatarUrl: "https://example.com/avatar.png" } });

  for (const size of [
    { width: 1280, height: 720 },
    { width: 390, height: 700 },
  ]) {
    await page.setViewportSize(size);
    await page.goto(`/v/${user.memberId}`);
    const top = page.getByText("PUBLIC NODE");
    const copy = page.getByRole("button", { name: "COPY LINK" });
    const footer = page.getByText(/MEMBER SINCE/);
    await hydrated(copy);
    const inView = async (target: typeof top) => {
      const box = await target.boundingBox();
      return !!box && box.y >= 0 && box.y + box.height <= size.height;
    };

    await page.mouse.move(size.width / 2, size.height / 2);
    await page.mouse.wheel(0, 5000);
    await expect.poll(() => inView(footer), `${size.width}px: footer`).toBe(true);
    await expect.poll(() => inView(copy), `${size.width}px: COPY LINK`).toBe(true);
    await page.mouse.wheel(0, -5000);
    await expect.poll(() => inView(top), `${size.width}px: top of the card`).toBe(true);
  }
});

test("MEM-006 pagination", async ({ page, refreshCache }) => {
  // 50 members (3 already exist), 3 probationary (1 already exists).
  await withBulk(refreshCache, { member: 47, probationary: 2 }, async () => {
    const ids = async (area: "members" | "probationary") => {
      const heading = page.getByRole("heading", { name: area === "members" ? /^members \(/i : /^probationary \(/i });
      const links = heading.locator("..").locator('a[href^="/v/"]');
      return (await links.evaluateAll((items) => items.map((item) => item.getAttribute("href")))) as string[];
    };
    const members = page.getByRole("heading", { name: /^members \(/i }).locator("..");

    const seen: string[] = [];
    let probationaryOnFirst: string[] = [];
    for (const [index, expected] of [24, 24, 2].entries()) {
      await page.goto(index === 0 ? "/members" : `/members?page=${index + 1}`);
      await expect(members.getByText(`Page ${index + 1} of 3`)).toBeVisible();
      const found = await ids("members");
      expect(found, `page ${index + 1}`).toHaveLength(expected);
      seen.push(...found);
      const probationary = await ids("probationary");
      if (index === 0) probationaryOnFirst = probationary;
      // Paging Members does not change the Probationary list.
      expect.soft(probationary, `probationary list on members page ${index + 1}`).toEqual(probationaryOnFirst);
    }
    expect(new Set(seen).size).toBe(50);
    expect(seen).toHaveLength(50);

    // Next and Previous work, and are disabled at the ends.
    const next = members.getByRole("link", { name: /Next/ });
    const previous = members.getByRole("link", { name: /Previous/ });
    await page.goto("/members");
    await expect(previous).toHaveAttribute("aria-disabled", "true");
    await next.click();
    await expect(members.getByText("Page 2 of 3")).toBeVisible();
    await next.click();
    await expect(members.getByText("Page 3 of 3")).toBeVisible();
    await expect(next).toHaveAttribute("aria-disabled", "true");
    await previous.click();
    await expect(members.getByText("Page 2 of 3")).toBeVisible();
  });
});

test("MEM-007 filtering resets the page", async ({ page, refreshCache }) => {
  await withBulk(refreshCache, { member: 30, probationary: 0 }, async () => {
    await page.goto("/members?page=2");
    const members = page.getByRole("heading", { name: /^members \(/i }).locator("..");
    await expect(members.getByText(/Page 2 of \d+/)).toBeVisible();
    const branch = page.getByRole("group", { name: /filter by branch/i });
    await branch.getByRole("link", { name: "CSE", exact: true }).click();

    // Results start at page 1.
    await expect(page).toHaveURL(/branch=CSE/);
    await expect.soft(members.getByText(/Page 1 of \d+/)).toBeVisible();
    await expect.soft(page).not.toHaveURL(/page=2/);
  });
});

test("PUB-007 status changes apply at once", async ({ createUser, adminPage: admin, page }) => {
  const user = await createUser({ name: "Flip Flop Person" });
  // The card's name; the page title repeats it.
  const name = page.locator(".t30-c-name", { hasText: "FLIP FLOP PERSON" });
  await page.goto(`/v/${user.memberId}`);
  await expect(name).toBeVisible();

  await openAdminRow(admin, "Members", user.email);
  admin.once("dialog", (dialog) => void dialog.accept());
  await admin.getByRole("button", { name: "Remove access" }).click();
  await expect(admin.getByText("Updated.")).toBeVisible();
  await page.reload();
  await expect(page.getByText(NOT_FOUND)).toBeVisible();
  await expect(name).toHaveCount(0);

  await openAdminRow(admin, "Pending", user.email);
  await admin.getByRole("button", { name: "Approve as member" }).click();
  await expect(admin.getByText("Updated.")).toBeVisible();
  await page.reload();
  await expect(name).toBeVisible();
});

test("MEM-003 search", async ({ createUser, page }) => {
  const tag = crypto.randomUUID().slice(0, 8);
  const member = await createUser({ name: `Quillon ${tag} Searchable` });
  const pending = await createUser({ status: "pending", name: `Hidden ${tag} Waiting` });
  const rows = page.locator('a[href^="/v/"]');
  const none = page.getByText("No nodes match these filters.");
  const search = async (term: string) => {
    await page.goto("/members");
    const box = page.getByLabel("Search members by name");
    await hydrated(box);
    await box.fill(term);
    await box.press("Enter");
    await expect(page).toHaveURL((url) => url.searchParams.get("q") === term);
  };

  // Part of a name, in a different case: matches only.
  await search(`QUILLON ${tag.toUpperCase()}`);
  await expect(rows).toHaveCount(1);
  await expect(rows).toHaveAttribute("href", `/v/${member.memberId}`);

  for (const term of ["zzzz", pending.name!, member.email]) {
    await search(term);
    await expect(none, term).toBeVisible();
    await expect(rows, term).toHaveCount(0);
  }
});

test("MEM-008 freshness", async ({ createUser, adminPage: admin, page }) => {
  const tag = crypto.randomUUID().slice(0, 8);
  const renamed = await createUser({ name: `Oldname ${tag}` });
  const removed = await createUser({ name: `Leaving ${tag}` });
  // Load the list first, so that it is cached.
  await page.goto("/members");
  await expect(page.getByText(`Oldname ${tag}`)).toBeVisible();
  await expect(page.getByText(`Leaving ${tag}`)).toBeVisible();

  await renamed.page.goto("/profile");
  const customize = renamed.page.getByRole("button", { name: "Customize" });
  await hydrated(customize);
  await customize.click();
  const drawer = renamed.page.getByRole("dialog");
  await drawer.getByLabel("NAME", { exact: true }).fill(`Newname ${tag}`);
  await drawer.getByRole("button", { name: "Save node" }).click();
  await expect(drawer).toBeHidden();
  await page.reload();
  await expect(page.getByText(`Newname ${tag}`)).toBeVisible();
  await expect(page.getByText(`Oldname ${tag}`)).toHaveCount(0);

  await openAdminRow(admin, "Members", removed.email);
  admin.once("dialog", (dialog) => void dialog.accept());
  await admin.getByRole("button", { name: "Remove access" }).click();
  await expect(admin.getByText("Updated.")).toBeVisible();
  await page.reload();
  await expect(page.getByText(`Newname ${tag}`)).toBeVisible();
  await expect(page.getByText(`Leaving ${tag}`)).toHaveCount(0);
});

test("LB-008 API", async ({ createUser, anonymousApi: api, page, refreshCache }) => {
  await deleteAllPoints();
  const bulk = await addMembers(52);
  try {
    const pending = await createUser({ status: "pending" });
    const probationary = await createUser({ status: "probationary" });
    // Distinct totals, so the order is the same everywhere. The pending user would lead.
    await addPoints(pending.id, 100);
    await addPoints(probationary.id, 90);
    for (const [index, id] of bulk.entries()) await addPoints(id, index + 1);
    await refreshCache();
    const hidden = await db().profile.findMany({ select: { id: true, email: true } });

    for (const period of ["all", "month"]) {
      const result = await api.get(period === "all" ? "/api/leaderboard" : "/api/leaderboard?period=month");
      expect(result.status, period).toBe(200);
      const rows: Record<string, unknown>[] = result.body.data;
      expect(rows.length, period).toBe(50);
      for (const row of rows) {
        expect(Object.keys(row).sort()).toEqual(
          ["avatar_url", "branch", "member_id", "name", "points", "rank", "status", "year"],
        );
        expect(["member", "probationary"]).toContain(row.status);
      }
      expect(rows[0]).toMatchObject({ member_id: probationary.memberId, points: 90, rank: 1 });
      const text = JSON.stringify(result.body.data);
      expect(text).not.toContain(pending.memberId);
      expect(text).not.toContain("@e2e.test");
      for (const { id, email } of hidden) {
        expect(text).not.toContain(id);
        expect(text).not.toContain(email);
      }

      // The page shows the same rows.
      await page.goto(period === "all" ? "/leaderboard" : "/leaderboard?period=month");
      const shown = page.locator("a.t30-leaderboard-row");
      await expect(shown).toHaveCount(rows.length);
      const onPage = await shown.evaluateAll((items) =>
        items.map((item) => [
          item.getAttribute("href"),
          item.firstElementChild!.textContent,
          item.lastElementChild!.textContent,
        ]),
      );
      expect(onPage, period).toEqual(rows.map((row) => [`/v/${row.member_id}`, `#${row.rank}`, String(row.points)]));
    }
  } finally {
    await deleteAllPoints();
    await db().profile.deleteMany({ where: { id: { in: bulk } } });
    await refreshCache();
  }
});

test("LB-010 community scores", async ({ createUser, anonymousApi: api }) => {
  const community = await addCommunity("E2E community board");
  // With the probationary user: 21 approved scores, one more than the limit.
  const bulk = await addMembers(20);
  try {
    const pending = await createUser({ status: "pending" });
    const probationary = await createUser({ status: "probationary" });
    // The pending user would lead.
    await addCommunityScore(pending.id, community.id, 100);
    await addCommunityScore(probationary.id, community.id, 90);
    for (const [index, id] of bulk.entries()) await addCommunityScore(id, community.id, index + 1);

    const result = await api.get(`/api/leaderboard?community=${community.slug}`);
    expect(result.status).toBe(200);
    const rows: { member_id: string; status: string; points: number; rank: number }[] = result.body.data;
    expect(rows.map((row) => row.member_id)).not.toContain(pending.memberId);
    expect(rows.map((row) => row.status)).not.toContain("pending");
    expect(rows[0]).toMatchObject({ member_id: probationary.memberId, points: 90, rank: 1 });
    // 90, then 20 down to 2: the lowest score does not fit.
    expect(rows.map((row) => row.points)).toEqual([90, ...Array.from({ length: 19 }, (_, i) => 20 - i)]);
    expect(rows.map((row) => row.rank)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  } finally {
    // Removes its scores too.
    await db().community.delete({ where: { id: community.id } });
    await db().profile.deleteMany({ where: { id: { in: bulk } } });
  }
});
