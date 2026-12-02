import { addCommunity, addCommunityScore, addMembers, addPoints, db, deleteAllPoints } from "../db";
import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures";
import { BRAND_DOMAIN, hydrated, NOT_FOUND, openAdminRow } from "../flows";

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

// --- Leaderboard, tranche 5 ---

const rowsOf = (page: Page) => page.locator("a.t30-leaderboard-row");
const rowTexts = (page: Page) =>
  rowsOf(page).evaluateAll((items) =>
    items.map((item) => ({
      href: item.getAttribute("href"),
      rank: item.firstElementChild!.textContent,
      points: item.lastElementChild!.textContent,
      text: item.textContent ?? "",
    })),
  );

/** Awards made by hand, for users that are removed afterwards. Starts from no points at all. */
async function withPoints(
  refreshCache: () => Promise<void>,
  setup: () => Promise<void>,
  run: () => Promise<void>,
  extraCleanup: () => Promise<void> = async () => {},
) {
  await deleteAllPoints();
  try {
    await setup();
    await refreshCache();
    await run();
  } finally {
    await deleteAllPoints();
    await extraCleanup();
    await refreshCache();
  }
}

test("LB-001 empty", async ({ page, refreshCache }) => {
  await withPoints(refreshCache, async () => {}, async () => {
    await page.goto("/leaderboard");
    await expect(page.getByText("No points awarded yet.")).toBeVisible();
    await expect(rowsOf(page)).toHaveCount(0);
  });
});

test("LB-002 ranking", async ({ createUser, page, refreshCache }) => {
  const tag = crypto.randomUUID().slice(0, 6);
  const first = await createUser({ name: `Rank A ${tag}` });
  const tiedOne = await createUser({ name: `Rank B ${tag}` });
  const tiedTwo = await createUser({ name: `Rank C ${tag}` });
  const probationary = await createUser({ name: `Rank D ${tag}`, status: "probationary" });
  await withPoints(
    refreshCache,
    async () => {
      await addPoints(first.id, 30);
      await addPoints(tiedOne.id, 20);
      await addPoints(tiedTwo.id, 20);
      await addPoints(probationary.id, 5);
    },
    async () => {
      // A logged-out visitor.
      await page.goto("/leaderboard");
      await expect(rowsOf(page)).toHaveCount(4);
      const rows = await rowTexts(page);
      // Ties share a rank and the next one skips: 1, 2, 2, 4.
      expect(rows.map((row) => [row.rank, row.points])).toEqual([["#1", "30"], ["#2", "20"], ["#2", "20"], ["#4", "5"]]);
      expect(rows[0].href).toBe(`/v/${first.memberId}`);
      expect(rows.slice(1, 3).map((row) => row.href).sort()).toEqual([`/v/${tiedOne.memberId}`, `/v/${tiedTwo.memberId}`].sort());
      expect(rows[3].href).toBe(`/v/${probationary.memberId}`);
      // Only the probationary row is badged.
      expect(rows.map((row) => /Probationary/.test(row.text))).toEqual([false, false, false, true]);
      // No emails anywhere on the page.
      expect(await page.content()).not.toContain("@e2e.test");
    },
  );
});

test("LB-003 sums, zero and negatives", async ({ createUser, page, refreshCache }) => {
  const tag = crypto.randomUUID().slice(0, 6);
  const sum = await createUser({ name: `Sum Fifteen ${tag}` });
  const zero = await createUser({ name: `Sum Zero ${tag}` });
  const negative = await createUser({ name: `Sum Negative ${tag}` });
  await withPoints(
    refreshCache,
    async () => {
      await addPoints(sum.id, 10);
      await addPoints(sum.id, 5);
      await addPoints(zero.id, 10);
      await addPoints(zero.id, -10);
      await addPoints(negative.id, -5);
    },
    async () => {
      await page.goto("/leaderboard");
      await expect(rowsOf(page)).toHaveCount(2);
      const rows = await rowTexts(page);
      expect(rows.map((row) => row.href)).toEqual([`/v/${sum.memberId}`, `/v/${negative.memberId}`]);
      expect(rows.map((row) => row.points)).toEqual(["15", "-5"]);
      expect(rows.map((row) => row.rank)).toEqual(["#1", "#2"]);
      await expect(page.getByText(`Sum Zero ${tag}`)).toHaveCount(0);
    },
  );
});

test("LB-004 this month", async ({ createUser, page, refreshCache }) => {
  const tag = crypto.randomUUID().slice(0, 6);
  const both = await createUser({ name: `Month Both ${tag}` });
  const old = await createUser({ name: `Month Old ${tag}` });
  // The first instant of this month in India (UTC+5:30, no daylight saving time).
  const shifted = new Date(Date.now() + 5.5 * 3600_000);
  const monthStart = new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), 1) - 5.5 * 3600_000);
  await withPoints(
    refreshCache,
    async () => {
      await addPoints(both.id, 10, new Date(monthStart.getTime() - 60_000));
      await addPoints(both.id, 5, new Date(monthStart.getTime() + 60_000));
      await addPoints(old.id, 7, new Date(monthStart.getTime() - 60_000));
    },
    async () => {
      const tab = (name: string) => page.getByRole("navigation", { name: "Leaderboard period" }).getByRole("link", { name });
      await page.goto("/leaderboard");
      await expect(tab("All time")).toHaveAttribute("aria-current", "page");
      await expect(tab("This month")).not.toHaveAttribute("aria-current", "page");
      await expect(page.getByText("GLOBAL RANKINGS // ALL TIME")).toBeVisible();
      expect((await rowTexts(page)).map((row) => row.points)).toEqual(["15", "7"]);

      await tab("This month").click();
      await expect(page).toHaveURL(/period=month/);
      await expect(tab("This month")).toHaveAttribute("aria-current", "page");
      await expect(page.getByText("GLOBAL RANKINGS // THIS MONTH")).toBeVisible();
      const rows = await rowTexts(page);
      expect(rows.map((row) => [row.href, row.points])).toEqual([[`/v/${both.memberId}`, "5"]]);

      await page.goto("/leaderboard?period=bogus");
      await expect(page.getByText("GLOBAL RANKINGS // ALL TIME")).toBeVisible();
      await expect(tab("All time")).toHaveAttribute("aria-current", "page");
    },
  );
});

test("LB-006 your rank", async ({ createUser, browser, refreshCache }) => {
  const below = await createUser({ name: "Rank Below Fifty" });
  const nobody = await createUser({ name: "Rank No Points" });
  const pending = await createUser({ name: "Rank Pending", status: "pending" });
  const top = await createUser({ name: "Rank Top Scorer" });
  let bulk: string[] = [];
  await withPoints(
    refreshCache,
    async () => {
      bulk = await addMembers(50);
      // 50 members with 10 to 59 points and one with 1000: the signed-in member, with 3, is 52nd.
      for (const [index, id] of bulk.entries()) await addPoints(id, 10 + index);
      await addPoints(below.id, 3);
      await addPoints(pending.id, 500);
      await addPoints(top.id, 1000);
    },
    async () => {
      const yourRow = (page: Page) => page.getByText("Your rank", { exact: true });
      const visit = async (page: Page, rows = 50) => {
        await page.goto("/leaderboard");
        await expect(rowsOf(page)).toHaveCount(rows);
      };

      // Below the 50th: the top 50 plus their own row.
      await visit(below.page, 51);
      await expect(yourRow(below.page)).toBeVisible();
      const own = below.page.locator(`a.t30-leaderboard-row[href="/v/${below.memberId}"]`);
      await expect(own).toHaveCount(1);
      await expect(own.locator("> div").first()).toHaveText("#52");
      await expect(own.locator("> div").last()).toHaveText("3");
      expect(await rowsOf(below.page).count()).toBe(51);
      // The 50 rows above it do not include it.
      expect(((await rowTexts(below.page)).slice(0, 50)).map((row) => row.href)).not.toContain(`/v/${below.memberId}`);

      // No such row: in the top 50, no points, pending, logged out.
      for (const [label, user] of [["top 50", top], ["no points", nobody], ["pending", pending]] as const) {
        await visit(user.page);
        await expect(yourRow(user.page), label).toHaveCount(0);
      }
      const visitor = await browser.newContext();
      try {
        const page = await visitor.newPage();
        await visit(page);
        await expect(yourRow(page), "logged out").toHaveCount(0);
      } finally {
        await visitor.close();
      }
    },
    async () => {
      await db().profile.deleteMany({ where: { id: { in: bulk } } });
    },
  );
});

test("LB-009 API bad queries", async ({ anonymousApi: api }) => {
  // A repeated parameter is 400. Other invalid ones are 422.
  expect((await api.get("/api/leaderboard?period=all&period=month")).status).toBe(400);
  for (const query of ["period=week", "foo=1", "community=bad%20slug!"]) {
    const result = await api.get(`/api/leaderboard?${query}`);
    expect(result.status, query).toBe(422);
  }
  // An unknown community is not an error.
  const unknown = await api.get("/api/leaderboard?community=unknown");
  expect(unknown.status).toBe(200);
  expect(unknown.body.data).toEqual([]);
});

// --- Public profile and members, tranche 6 ---

test("PUB-002 probationary", async ({ createUser, page }) => {
  const user = await createUser({ status: "probationary", headline: "Learning in public" });
  await page.goto(`/v/${user.memberId}`);
  await expect(page.getByText("PROBATIONARY NODE")).toBeVisible();
  await expect(page.getByText("PUBLIC NODE")).toHaveCount(0);
  // Otherwise the same page.
  await expect(page).toHaveTitle(`${user.name} // TECH30`);
  await expect(page.locator(".t30-c-name")).toHaveText(user.name!.toUpperCase());
  await expect(page.getByText("Learning in public")).toBeVisible();
  await expect(page.locator(".t30-c-handle")).toHaveText(`${BRAND_DOMAIN}/v/${user.memberId}`);
  await expect(page.getByRole("button", { name: "COPY LINK" })).toBeVisible();
  expect(await page.content()).not.toContain(user.email);
});

test("PUB-005 bad IDs", async ({ page }) => {
  const ids = ["abc", "T30-XXXX", encodeURIComponent("<script>"), `T30-${"A".repeat(300)}`];
  for (const id of ids) {
    await page.goto(`/v/${id}`);
    await expect(page.getByText(NOT_FOUND), id.slice(0, 30)).toBeVisible();
    await expect(page.getByText("Something went wrong"), id.slice(0, 30)).toHaveCount(0);
  }
});

test("PUB-009 leaving the card", async ({ createUser, page }) => {
  const user = await createUser();
  const copy = page.getByRole("button", { name: "COPY LINK" });
  const open = async () => {
    await page.goto(`/v/${user.memberId}`);
    await hydrated(copy);
  };

  // 1. A click on text inside the card stays.
  await open();
  await page.locator(".t30-c-name").click();
  await expect(page).toHaveURL(`/v/${user.memberId}`);
  await expect(page.locator(".t30-c-name")).toBeVisible();

  // 2. A click outside the card goes to /members.
  await page.mouse.click(10, 400);
  await expect(page).toHaveURL("/members");

  // 3. Escape does too.
  await open();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL("/members");
});

test("MEM-002 row opens profile", async ({ createUser, page }) => {
  const tag = crypto.randomUUID().slice(0, 8);
  const user = await createUser({ name: `Clickable ${tag} Person` });
  await page.goto(`/members?q=${encodeURIComponent(`Clickable ${tag}`)}`);
  const row = page.locator(`a[href="/v/${user.memberId}"]`);
  await expect(row).toBeVisible();
  await row.click();
  await expect(page).toHaveURL(`/v/${user.memberId}`);
  await expect(page.locator(".t30-c-name")).toHaveText(user.name!.toUpperCase());
});

test("MEM-004 branch and year filters", async ({ createUser, page }) => {
  const tag = crypto.randomUUID().slice(0, 6).toUpperCase();
  const branchA = `ZA${tag}`;
  const branchB = `ZB${tag}`;
  const hiddenBranch = `ZP${tag}`;
  const one = await createUser({ name: `Filter One ${tag}`, branch: branchA, year: 3 });
  const two = await createUser({ name: `Filter Two ${tag}`, branch: branchA, year: 1 });
  const three = await createUser({ name: `Filter Three ${tag}`, branch: branchB, year: 3 });
  // A pending user's branch is not offered.
  await createUser({ name: `Filter Pending ${tag}`, status: "pending", branch: hiddenBranch, year: 4 });
  const rows = page.locator('a[href^="/v/"]');
  const group = (name: "branch" | "year") => page.getByRole("group", { name: `Filter by ${name}` });
  const chip = (name: "branch" | "year", label: string) => group(name).getByRole("link", { name: label, exact: true });
  const href = (user: { memberId: string }) => `/v/${user.memberId}`;

  await page.goto("/members");
  // Chips list only values held by approved users.
  await expect(chip("branch", branchA)).toBeVisible();
  await expect(chip("branch", branchB)).toBeVisible();
  await expect(chip("branch", hiddenBranch)).toHaveCount(0);
  const approved = await db().profile.findMany({ where: { status: { in: ["member", "probationary"] } }, select: { branch: true, year: true } });
  const years = [...new Set(approved.map((p) => p.year).filter((y): y is number => y !== null))].sort();
  await expect(group("year").getByRole("link").filter({ hasNotText: "Clear" })).toHaveText(years.map(String));

  // 1. A branch, then a year, then a search: they combine.
  await chip("branch", branchA).click();
  await expect(page).toHaveURL((url) => url.searchParams.get("branch") === branchA && !url.searchParams.has("year"));
  await expect(chip("branch", branchA)).toHaveAttribute("aria-pressed", "true");
  await expect(rows.filter({ hasText: one.name! })).toHaveCount(1);
  await expect(rows.filter({ hasText: two.name! })).toHaveCount(1);
  await expect(rows.filter({ hasText: three.name! })).toHaveCount(0);

  await chip("year", "3").click();
  await expect(page).toHaveURL((url) => url.searchParams.get("branch") === branchA && url.searchParams.get("year") === "3");
  await expect(chip("year", "3")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(`a[href="${href(one)}"]`)).toHaveCount(1);
  await expect(page.locator(`a[href="${href(two)}"]`)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /^members \(1\)/i })).toBeVisible();

  const search = page.getByLabel("Search members by name");
  await hydrated(search);
  await search.fill(`Filter One ${tag}`);
  await search.press("Enter");
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("q") === `Filter One ${tag}` && url.searchParams.get("branch") === branchA && url.searchParams.get("year") === "3",
  );
  await expect(page.locator(`a[href="${href(one)}"]`)).toHaveCount(1);

  // 2. Each can be removed on its own, and removing one keeps the others.
  await chip("year", "3").click(); // the active chip
  await expect(page).toHaveURL((url) => !url.searchParams.has("year") && url.searchParams.get("branch") === branchA);
  await expect(chip("year", "3")).toHaveAttribute("aria-pressed", "false");
  await chip("year", "3").click();
  await expect(page).toHaveURL((url) => url.searchParams.get("year") === "3" && url.searchParams.get("branch") === branchA);
  await group("branch").getByRole("link", { name: "Clear" }).click(); // "Clear" keeps the year
  await expect(page).toHaveURL((url) => !url.searchParams.has("branch") && url.searchParams.get("year") === "3");
  await expect(chip("branch", branchA)).toHaveAttribute("aria-pressed", "false");
  await group("year").getByRole("link", { name: "Clear" }).click();
  await expect(page).toHaveURL((url) => !url.searchParams.has("branch") && !url.searchParams.has("year"));
  await expect(group("year").getByRole("link", { name: "Clear" })).toHaveCount(0);
});
