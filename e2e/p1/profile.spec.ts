import type { Locator, Page } from "@playwright/test";
import { PREMADE_SIGILS } from "../../app/lib/sigils";
import { deleteProfileRow, getProfile } from "../db";
import { expect, test } from "../fixtures";
import { hydrated, NOT_FOUND } from "../flows";

const BEFORE = "Before Name";
const incomplete = { status: "probationary", name: BEFORE, branch: null, year: null, role: null } as const;
const text = (n: number) => "abcdefghij".repeat(Math.ceil(n / 10)).slice(0, n);

async function openOnboarding(page: Page) {
  await page.goto("/onboarding");
  await hydrated(page.locator("form"));
  return page.getByPlaceholder("YOUR DESIGNATION");
}

async function openDrawer(page: Page) {
  await page.goto("/profile");
  const customize = page.getByRole("button", { name: "Customize" });
  await hydrated(customize);
  await customize.click();
  return page.getByRole("dialog");
}

// SB-15: the return path to /admin is lost at login. Not fixed yet.
test.fixme("AUTH-003 admin while logged out", async ({ page }) => {
  await page.goto("/admin");
  // Login, with the way back to /admin kept.
  await expect(page).toHaveURL((url) => url.pathname === "/login" && url.searchParams.get("redirectTo") === "/admin");
  await expect(page.locator("body")).not.toContainText("Access Control");
});

test("ONB-005 empty or short name", async ({ createUser }) => {
  const user = await createUser(incomplete);
  const { page } = user;
  // The error sits after the three chip groups, as the form's last <div>.
  const message = page.locator("form > div").last().filter({ hasText: /(?=.*name)(?=.*at least 2 characters)/i });

  for (const value of ["", "a", "   "]) {
    const name = await openOnboarding(page);
    await name.fill(value);
    await page.getByRole("button", { name: "ENTER THE NETWORK →" }).click();
    // The page stays and says what is needed.
    await expect.soft(message, JSON.stringify(value)).toBeVisible();
    await expect.soft(page, JSON.stringify(value)).toHaveURL(/\/onboarding/);
    // Nothing is saved.
    expect((await getProfile(user.id))?.name, JSON.stringify(value)).toBe(BEFORE);
  }
});

test("ONB-006 name too long", async ({ createUser }) => {
  const user = await createUser(incomplete);
  const { page } = user;
  const name = await openOnboarding(page);
  await name.fill("");
  await name.pressSequentially(text(101));

  // Either the field stops at 100, or a plain message names the field and the limit.
  if ((await name.inputValue()).length > 100) {
    await page.getByRole("button", { name: "ENTER THE NETWORK →" }).click();
    const error = page.locator("form > div").last().filter({ hasText: /(?=.*name)(?=.*100)/i });
    await expect.soft(error).toBeVisible();
    expect((await getProfile(user.id))?.name).toBe(BEFORE);
  } else {
    expect((await name.inputValue()).length).toBe(100);
  }
});

test("ONB-007 alumni", async ({ createUser }) => {
  const user = await createUser(incomplete);
  const { page } = user;
  const name = await openOnboarding(page);
  await name.fill("Alum Person");
  await page.getByRole("button", { name: "ALUMNI", exact: true }).click();
  await page.getByRole("button", { name: "ENTER THE NETWORK →" }).click();

  await expect(page).toHaveURL("/profile");
  await expect(page.locator(".profile-tags")).toContainText(/alum/i);
});

test("PROF-004 pending user can leave", async ({ pendingPage: page }) => {
  await page.goto("/profile");
  await expect(page.getByText("Standing By")).toBeVisible();
  const signOut = page.getByRole("button", { name: /sign out/i }).or(page.getByRole("link", { name: /sign out/i }));
  const home = page.getByRole("link", { name: /home|back|tech30/i });
  await expect.soft(signOut.first(), "a way to sign out").toBeVisible();
  await expect.soft(home.first(), "a way to go home").toBeVisible();
});

// SB-02: the cohort shown is always the current year. Won't fix this round.
test.fixme("PROF-005 cohort is fixed", async ({ createUser }) => {
  const last = new Date().getFullYear() - 1;
  const user = await createUser({ cohort: last });
  const { page } = user;
  await page.goto("/profile");
  await expect(page.locator(".profile-tile").filter({ hasText: "Cohort" })).toContainText(String(last));
  await expect(page.locator(".t30-c-field").filter({ hasText: "COHORT" })).toContainText(String(last));
  // The PNG's cohort needs a pixel check; the file name is all this can see.
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /Download Member Card/i }).click();
  expect((await download).suggestedFilename()).toBe(`tech30-${user.memberId}.png`);
});

// SB-19: a signed-in user without a profile is not offered a new sign-in. Not fixed yet.
test.fixme("PROF-008 signed-in user without a profile", async ({ createUser }) => {
  const user = await createUser();
  await deleteProfileRow(user.id);
  await user.page.goto("/profile");
  // A page that offers to sign in again, not a dead-end 404.
  await expect(user.page.getByText(NOT_FOUND)).toHaveCount(0);
  await expect(user.page.getByRole("link", { name: /sign in/i }).first()).toBeVisible();
});

test("PROF-015 name and headline limits", async ({ createUser }) => {
  const user = await createUser();
  const { page } = user;
  const cases = [
    { label: "NAME", word: /name/i, limit: 100, column: "name" as const },
    { label: "HEADLINE", word: /headline/i, limit: 120, column: "headline" as const },
  ];
  for (const { label, word, limit, column } of cases) {
    const drawer = await openDrawer(page);
    const input = drawer.getByLabel(label, { exact: true });
    const before = (await getProfile(user.id))?.[column] ?? null;

    // Over the limit: the field stops, or a message names the field and the limit.
    await input.fill(text(limit + 1));
    const max = await input.getAttribute("maxlength");
    if (max === null || Number(max) > limit) {
      await drawer.getByRole("button", { name: "Save node" }).click();
      const note = drawer.locator(".profile-foot-note");
      await expect.soft(note, label).toHaveText(new RegExp(`(?=.*${word.source})(?=.*${limit})`, "i"));
      expect((await getProfile(user.id))?.[column] ?? null, label).toBe(before);
    }

    // At the limit: saved.
    await input.fill(text(limit));
    await drawer.getByRole("button", { name: "Save node" }).click();
    await expect(drawer).toBeHidden();
    expect((await getProfile(user.id))?.[column], label).toBe(text(limit));
  }
});

test("PROF-017 alumni", async ({ createUser }) => {
  const { page } = await createUser();
  let drawer = await openDrawer(page);
  await drawer.getByRole("button", { name: "ALUM", exact: true }).click();
  await drawer.getByRole("button", { name: "Save node" }).click();
  await expect(drawer).toBeHidden();
  await expect.soft(page.locator(".profile-tags")).toContainText(/alum/i);

  await page.getByRole("button", { name: "Customize" }).click();
  drawer = page.getByRole("dialog");
  await expect.soft(drawer.getByRole("button", { name: "ALUM", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("PROF-018 values outside the lists survive", async ({ createUser }) => {
  for (const { year, role } of [
    { year: 2, role: "Developer" },
    { year: 5, role: "Developer" },
  ]) {
    const user = await createUser({ year, role });
    const drawer = await openDrawer(user.page);
    await drawer.getByLabel("HEADLINE").fill(`Only the headline, year ${year}`);
    await drawer.getByRole("button", { name: "Save node" }).click();
    await expect(drawer).toBeHidden();
    expect(await getProfile(user.id), `year ${year}`).toMatchObject({ role, year, headline: `Only the headline, year ${year}` });
  }
});

test("PROF-020 bad links", async ({ createUser }) => {
  const user = await createUser();
  const { page } = user;
  const drawer = await openDrawer(page);
  await drawer.getByRole("button", { name: /Add link/ }).click();
  const link = drawer.getByLabel("Link 1");
  const note = drawer.locator(".profile-foot-note");

  for (const bad of [
    "http://example.com",
    "example.com",
    "javascript:alert(1)",
    `https://example.com/${"a".repeat(181)}`,
  ]) {
    await link.fill(bad);
    await drawer.getByRole("button", { name: "Save node" }).click();
    // Rejected in the drawer, which keeps the entry; nothing is saved.
    await expect(note).toHaveText(/\S/);
    await expect(drawer).toBeVisible();
    await expect(link).toHaveValue(bad);
    expect((await getProfile(user.id))?.links, bad).toEqual([]);
    // The message says which link, and why.
    await expect.soft(note, `${bad.slice(0, 30)}: which link`).toHaveText(/link\s*1|first link/i);
    await expect.soft(note, `${bad.slice(0, 30)}: why`).toHaveText(/https|valid|200/i);
  }
});

test("PROF-063 sigil save failure", async ({ createUser }) => {
  const { page } = await createUser();
  const drawer = await openDrawer(page);
  const sigil = page.locator(".t30-card .t30-sigil i");
  const read = (cells: Locator) => cells.evaluateAll((items) => items.map((item) => item.classList.contains("t30-on")));
  const old = await read(sigil);
  const next = PREMADE_SIGILS.find((premade) => premade.cells.join() !== old.join())!;

  await page.route("**/api/profile", (route) =>
    route.request().method() === "PATCH" ? route.abort("failed") : route.fallback(),
  );
  await drawer.getByRole("button", { name: "Change sigil" }).click();
  const editor = page.getByRole("dialog", { name: "Sigil customization" });
  await editor.getByTitle(next.name, { exact: true }).click();
  await editor.getByRole("button", { name: /SAVE SIGIL/ }).click();

  // An error shows, and the old sigil is back.
  await expect(drawer.locator(".profile-err")).toBeVisible();
  await expect.poll(() => read(sigil)).toEqual(old);
});
