import { addMembers, db } from "../db";
import { expect, test } from "../fixtures";
import { hydrated } from "../flows";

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
