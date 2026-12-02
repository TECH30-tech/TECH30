import type { Locator, Page, Route } from "@playwright/test";
import { PREMADE_SIGILS } from "../../app/lib/sigils";
import { addCommunity, addCommunityMember, db, deleteProfileRow, getProfile, getSavedProfile } from "../db";
import { BASE_URL } from "../api";
import { expect, test } from "../fixtures";
import { BRAND_DOMAIN, hydrated, NOT_FOUND } from "../flows";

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

test("ONB-010 pending user", async ({ createUser }) => {
  const user = await createUser({ ...incomplete, status: "pending" });
  const { page } = user;
  const name = await openOnboarding(page);
  await name.fill("Pending Newcomer");
  await page.getByRole("button", { name: "ENTER THE NETWORK →" }).click();

  await expect(page).toHaveURL("/profile");
  await expect(page.getByText("Standing By")).toBeVisible();
  expect(await getProfile(user.id)).toMatchObject({ name: "Pending Newcomer", status: "pending" });
});

test("PROF-021 save failure and double submit", async ({ createUser }) => {
  const user = await createUser();
  const { page } = user;
  const drawer = await openDrawer(page);
  const headline = drawer.getByLabel("HEADLINE");
  const save = drawer.getByRole("button", { name: "Save node" });
  await headline.fill("Kept through a failure");

  // Network blocked: an error shows and the edit remains.
  const block = (route: Route) =>
    route.request().method() === "PATCH" ? route.abort("failed") : route.fallback();
  await page.route("**/api/profile", block);
  await save.click();
  await expect(drawer.locator(".profile-foot-note.profile-err")).toHaveText(/\S/);
  await expect(headline).toHaveValue("Kept through a failure");
  expect((await getProfile(user.id))?.headline).toBeNull();
  await page.unroute("**/api/profile", block);

  // Restored, with a held response.
  let sent = 0;
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/profile", async (route) => {
    if (route.request().method() !== "PATCH") return route.fallback();
    sent += 1;
    await held;
    await route.fallback();
  });
  await save.click();
  await expect(drawer.getByText("Saving…")).toBeVisible();
  for (let i = 0; i < 3; i++) await save.click({ force: true });

  // Controls are locked.
  await expect(save).toBeDisabled();
  await expect(drawer.getByRole("button", { name: "Cancel" })).toBeDisabled();
  await expect(drawer.getByRole("button", { name: "Close" })).toBeDisabled();
  await expect(drawer.getByRole("button", { name: "Change sigil" })).toBeDisabled();
  for (const label of ["NAME", "HEADLINE", "PROFESSIONAL SUMMARY", "RESUME LINK"]) {
    await expect(drawer.getByLabel(label, { exact: true }), label).not.toBeEditable();
  }
  await expect(drawer.getByLabel("ROLE", { exact: true })).toBeDisabled();
  await expect(drawer.getByRole("button", { name: "CSE", exact: true })).toBeDisabled();

  // Escape and Back do nothing.
  await page.keyboard.press("Escape");
  await page.goBack();
  await expect.poll(() => page.evaluate(() => Boolean(history.state?.t30Drawer))).toBe(true);
  await expect(page).toHaveURL("/profile");
  await expect(drawer.getByText("Saving…")).toBeVisible();
  await expect(drawer.getByText("Discard changes?")).toHaveCount(0);

  release();
  await expect(drawer).toBeHidden();
  expect(sent).toBe(1);
  expect((await getProfile(user.id))?.headline).toBe("Kept through a failure");
});

test("PROF-062 sigil does not save other edits", async ({ createUser }) => {
  const user = await createUser({ headline: "Saved headline" });
  const { page } = user;
  const drawer = await openDrawer(page);
  const old = await page
    .locator(".t30-card .t30-sigil i")
    .evaluateAll((items) => items.map((item) => item.classList.contains("t30-on")));
  const next = PREMADE_SIGILS.find((premade) => premade.cells.join() !== old.join())!;

  await drawer.getByLabel("HEADLINE").fill("Never saved");
  await drawer.getByRole("button", { name: "Change sigil" }).click();
  const editor = page.getByRole("dialog", { name: "Sigil customization" });
  await editor.getByTitle(next.name, { exact: true }).click();
  await editor.getByRole("button", { name: /SAVE SIGIL/ }).click();
  await expect.poll(async () => (await getProfile(user.id))?.customSigil.join()).toBe(next.cells.map(Boolean).join());

  await drawer.getByRole("button", { name: "Cancel", exact: true }).click();
  await drawer.getByRole("button", { name: "Discard" }).click();
  await expect(drawer).toBeHidden();
  await expect(page.locator(".profile-headline")).toHaveText("Saved headline");
  expect(await getProfile(user.id)).toMatchObject({ headline: "Saved headline" });
});

test("PROF-080 read own profile", async ({ createUser }) => {
  const mine = await addCommunity("E2E own community");
  const theirs = await addCommunity("E2E other community");
  try {
    const user = await createUser();
    const other = await createUser();
    await addCommunityMember(user.id, mine.id);
    await addCommunityMember(other.id, theirs.id);
    const api = await user.api();
    const result = await api.get("/api/profile");

    expect(result.status).toBe(200);
    expect(result.headers["cache-control"]).toContain("no-store");
    const { profile, communities, membership } = result.body.data;
    expect(profile).toMatchObject({ id: user.id, email: user.email, membership_id: user.memberId });
    for (const key of Object.keys(profile)) expect(key, "snake_case").toMatch(/^[a-z]+(_[a-z]+)*$/);
    expect(communities.map((community: { id: string }) => community.id)).toEqual([mine.id]);
    expect(membership.membership_id).toBe(user.memberId);
    // Only this user's data.
    const text = JSON.stringify(result.body);
    for (const secret of [other.id, other.email, other.memberId, theirs.id]) expect(text).not.toContain(secret);
    await api.dispose();
  } finally {
    await db().community.deleteMany({ where: { id: { in: [mine.id, theirs.id] } } });
  }
});

test("PROF-084 partial update", async ({ createUser }) => {
  const user = await createUser({
    headline: "Before",
    bio: "A summary",
    links: ["https://example.com/a"],
    resumeUrl: "https://example.com/cv",
  });
  const api = await user.api();
  const row = async () => ({ ...(await getProfile(user.id))!, updatedAt: null });
  const read = async () => ({ ...(await api.get("/api/profile")).body.data.profile, updated_at: null });
  const before = await row();

  expect((await api.patch("/api/profile", { headline: "After" })).status).toBe(200);
  expect(await row()).toEqual({ ...before, headline: "After" });

  const visible = await read();
  expect((await api.patch("/api/profile", {})).status).toBe(200);
  expect(await read()).toEqual(visible);
  expect(await row()).toEqual({ ...before, headline: "After" });
  await api.dispose();
});

// --- Tranche 4 ---

const SIGIL = ".t30-card .t30-sigil i";
const cellsOf = (cells: Locator) => cells.evaluateAll((items) => items.map((item) => item.classList.contains("t30-on")));
const saveButton = (drawer: Locator) => drawer.getByRole("button", { name: "Save node" });
const customize = (page: Page) => page.getByRole("button", { name: "Customize" });
const discardPrompt = (page: Page) => page.getByText("Discard changes?");

/** The drawer has focused its Name field: its key handlers are in place. */
async function opened(page: Page) {
  const drawer = page.getByRole("dialog", { name: "// EDITING NODE" });
  await expect(drawer.getByLabel("NAME", { exact: true })).toBeFocused();
  return drawer;
}

/** Presses Customize on a page that is already loaded. */
async function reopen(page: Page) {
  await customize(page).click();
  return opened(page);
}

/** The drawer's own history entry is there (true) or gone (false). */
const drawerEntry = (page: Page, present: boolean) =>
  expect.poll(() => page.evaluate(() => Boolean(history.state?.t30Drawer))).toBe(present);

/** Edits the headline so the drawer has unsaved changes. */
async function makeDirty(drawer: Locator, value = "Unsaved headline") {
  await drawer.getByLabel("HEADLINE").fill(value);
  await expect(drawer.getByText("Unsaved changes")).toBeVisible();
}

test("PROF-002 probationary view", async ({ probationaryPage: page }) => {
  await page.goto("/profile");
  await expect(page.getByRole("heading", { name: "YOU'RE IN." })).toBeVisible();
  const status = page.locator(".profile-tile").filter({ has: page.getByText("Status", { exact: true }) });
  await expect(status).toContainText("PROBATIONARY");
  await expect(page.locator(".t30-card .t30-c-name")).toHaveText("E2E PROBATIONARY");
  await expect(page.locator(".t30-card .t30-c-handle")).toContainText("/v/T30-");
  await expect(page.locator(".profile-name")).toHaveText("E2E probationary");
  await expect(page.locator(".profile-details input, .profile-details textarea")).toHaveCount(0);
  await expect(customize(page)).toBeVisible();
});

test("PROF-011 cancel clean and dirty", async ({ createUser }) => {
  const user = await createUser({ headline: "Saved headline" });
  const { page } = user;
  await openDrawer(page);
  let drawer = await opened(page);

  // 1. Clean: Cancel closes at once.
  await drawer.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(drawer).toBeHidden();

  // 2. Dirty: Cancel asks.
  drawer = await reopen(page);
  await makeDirty(drawer, "Changed headline");
  await drawer.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(discardPrompt(page)).toBeVisible();

  // 3. Keep editing: the edit stays, focus on Cancel.
  await drawer.getByRole("button", { name: "Keep editing" }).click();
  await expect(drawer.getByLabel("HEADLINE")).toHaveValue("Changed headline");
  await expect(drawer.getByRole("button", { name: "Cancel", exact: true })).toBeFocused();

  // 4. Cancel, Discard: closed, saved headline unchanged, also after reopening.
  await drawer.getByRole("button", { name: "Cancel", exact: true }).click();
  await drawer.getByRole("button", { name: "Discard" }).click();
  await expect(drawer).toBeHidden();
  await expect(page.locator(".profile-headline")).toHaveText("Saved headline");
  drawer = await reopen(page);
  await expect(drawer.getByLabel("HEADLINE")).toHaveValue("Saved headline");
  expect((await getProfile(user.id))?.headline).toBe("Saved headline");
});

test("PROF-012 Escape, ✕ and backdrop", async ({ createUser }) => {
  const { page } = await createUser({ headline: "Saved headline" });
  await openDrawer(page);
  let drawer = await opened(page);
  const outside = () => page.locator(".profile-backdrop").click({ position: { x: 5, y: 5 } });
  const close = () => drawer.getByRole("button", { name: "Close" }).click();

  // 1. Clean: all three close.
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  drawer = await reopen(page);
  await close();
  await expect(drawer).toBeHidden();
  drawer = await reopen(page);
  await outside();
  await expect(drawer).toBeHidden();

  // 2. Dirty: Escape and ✕ ask. An outside click does nothing.
  drawer = await reopen(page);
  await makeDirty(drawer);
  await page.keyboard.press("Escape");
  await expect(discardPrompt(page)).toBeVisible();
  await drawer.getByRole("button", { name: "Keep editing" }).click();
  await expect(discardPrompt(page)).toHaveCount(0);
  await close();
  await expect(discardPrompt(page)).toBeVisible();
  await drawer.getByRole("button", { name: "Keep editing" }).click();
  await expect(discardPrompt(page)).toHaveCount(0);
  await outside();
  await expect(drawer).toBeVisible();
  await expect(discardPrompt(page)).toHaveCount(0);
  await expect(drawer.getByLabel("HEADLINE")).toHaveValue("Unsaved headline");
});

test("PROF-014 name required", async ({ createUser }) => {
  const user = await createUser({ name: "Kept Name" });
  const { page } = user;
  await openDrawer(page);
  const drawer = await opened(page);
  const note = drawer.locator(".profile-foot-note");

  for (const value of ["", "a"]) {
    await drawer.getByLabel("NAME", { exact: true }).fill(value);
    await saveButton(drawer).click();
    await expect(note, JSON.stringify(value)).toHaveText("Name is required");
    await expect(drawer).toBeVisible();
    expect((await getProfile(user.id))?.name, JSON.stringify(value)).toBe("Kept Name");
  }
});

test("PROF-016 clearing optional fields", async ({ createUser }) => {
  const user = await createUser({ headline: "A headline", bio: "A summary", resumeUrl: "https://example.com/cv" });
  const { page } = user;
  await openDrawer(page);
  const drawer = await opened(page);

  await drawer.getByLabel("HEADLINE").fill("");
  await drawer.getByLabel("PROFESSIONAL SUMMARY").fill("");
  await drawer.getByLabel("RESUME LINK").fill("");
  await drawer.getByRole("button", { name: "CSE", exact: true }).click(); // a second press clears it
  await drawer.getByRole("button", { name: "2ND", exact: true }).click();
  await drawer.getByLabel("ROLE", { exact: true }).selectOption({ label: "—" });
  await saveButton(drawer).click();
  await expect(drawer).toBeHidden();
  await page.reload();

  await expect(page.locator(".profile-headline")).toHaveText("No headline yet");
  await expect(page.getByText("Add a professional summary. Use Customize to write one.")).toBeVisible();
  await expect(page.getByText("No resume linked")).toBeVisible();
  for (const key of ["BRANCH", "YEAR", "ROLE"]) {
    await expect(page.locator(".profile-tags"), key).toContainText(new RegExp(`${key}\\s+—`));
  }
  expect(await getProfile(user.id)).toMatchObject({
    headline: null,
    bio: null,
    resumeUrl: null,
    branch: null,
    year: null,
    role: null,
  });
});

test("PROF-019 links", async ({ createUser }) => {
  const user = await createUser();
  const { page } = user;
  const urls = ["https://example.com/one", "https://example.com/two", "https://example.com/three"];
  await openDrawer(page);
  let drawer = await opened(page);
  const add = drawer.getByRole("button", { name: /Add link/ });

  // 1. Three links; the button goes away at three.
  for (const [i, url] of urls.entries()) {
    await add.click();
    await drawer.getByLabel(`Link ${i + 1}`).fill(url);
  }
  await expect(add).toHaveCount(0);
  await saveButton(drawer).click();
  await expect(drawer).toBeHidden();
  expect((await getProfile(user.id))?.links).toEqual(urls);

  // 2. All three are on the public profile.
  await page.goto(`/v/${user.memberId}`);
  for (const url of urls) {
    await expect(page.getByRole("link", { name: url.replace("https://", "") })).toHaveAttribute("href", url);
  }

  // 3. Remove one and add an empty row: neither is saved.
  await page.goto("/profile");
  await hydrated(customize(page));
  drawer = await reopen(page);
  await drawer.getByRole("button", { name: "remove link" }).nth(1).click();
  await expect(add).toBeVisible();
  await add.click();
  await expect(drawer.getByLabel("Link 3")).toHaveValue("");
  await saveButton(drawer).click();
  await expect(drawer).toBeHidden();
  expect((await getProfile(user.id))?.links).toEqual([urls[0], urls[2]]);
});

test("PROF-022 leaving with unsaved changes", async ({ createUser }) => {
  const { page } = await createUser();
  const warnings: string[] = [];
  let answer: "accept" | "dismiss" = "accept";
  page.on("dialog", (dialog) => {
    warnings.push(dialog.type());
    void (answer === "accept" ? dialog.accept() : dialog.dismiss());
  });

  // 1. Dirty: reload warns.
  await openDrawer(page);
  let drawer = await opened(page);
  await makeDirty(drawer);
  await page.reload();
  expect(warnings).toEqual(["beforeunload"]);

  // Dirty: closing the tab warns. Dismissing keeps the page open.
  drawer = await openDrawer(page);
  await opened(page);
  await makeDirty(drawer);
  answer = "dismiss";
  await page.close({ runBeforeUnload: true });
  await expect.poll(() => warnings).toEqual(["beforeunload", "beforeunload"]);
  expect(page.isClosed()).toBe(false);

  // 2. Clean: neither warns.
  await drawer.getByRole("button", { name: "Cancel", exact: true }).click();
  await drawer.getByRole("button", { name: "Discard" }).click();
  await expect(drawer).toBeHidden();
  answer = "accept";
  await page.reload();
  await openDrawer(page);
  await opened(page);
  await page.reload();
  expect(warnings).toHaveLength(2);
  await page.close({ runBeforeUnload: true });
  await expect.poll(() => page.isClosed()).toBe(true);
  expect(warnings).toHaveLength(2);
});

test("PROF-030 600 characters", async ({ createUser }) => {
  const user = await createUser();
  const { page } = user;
  const summary = text(600);
  await openDrawer(page);
  let drawer = await opened(page);
  await drawer.getByLabel("PROFESSIONAL SUMMARY").fill(summary);
  await expect(drawer.getByText("600/600")).toBeVisible();
  await saveButton(drawer).click();
  await expect(drawer).toBeHidden();
  await page.reload();

  await expect(page.locator("#profile-summary-text")).toHaveText(summary);
  expect((await getProfile(user.id))?.bio).toBe(summary);
  drawer = await openDrawer(page);
  await expect(drawer.getByLabel("PROFESSIONAL SUMMARY")).toHaveValue(summary);
  await expect(drawer.getByText("600/600")).toBeVisible();
});

test("PROF-031 over 600 in the form", async ({ createUser }) => {
  const { page } = await createUser();
  await openDrawer(page);
  const drawer = await opened(page);
  const field = drawer.getByLabel("PROFESSIONAL SUMMARY");
  const counter = drawer.locator("#profile-bio-count");

  // 1. A 601st character is not accepted.
  await field.fill(text(600));
  await field.press("End");
  await page.keyboard.type("z");
  await expect(field).toHaveValue(text(600));
  await expect(counter).toHaveText("600/600");

  // 2. A paste of 800 characters into an empty field is cut at 600.
  await field.fill("");
  await field.focus();
  await page.keyboard.insertText(text(800));
  await expect(counter).toHaveText("600/600");
  expect((await field.inputValue()).length).toBe(600);
});

test("PROF-040 valid link", async ({ createUser }) => {
  const user = await createUser();
  const { page } = user;
  await page.context().route("https://drive.google.com/**", (route) => route.fulfill({ body: "ok" }));
  await openDrawer(page);
  const drawer = await opened(page);
  await drawer.getByLabel("RESUME LINK").fill("https://drive.google.com/file/d/abc");
  await saveButton(drawer).click();
  await expect(drawer).toBeHidden();

  await expect(page.locator(".t30-resume-title")).toHaveText("Resume");
  await expect(page.locator(".t30-resume-host")).toHaveText("drive.google.com");
  const open = page.getByRole("link", { name: /Open resume on drive.google.com/ });
  await expect(open).toHaveAttribute("href", "https://drive.google.com/file/d/abc");
  await expect(open).toHaveAttribute("target", "_blank");
  await expect(open).toHaveAttribute("rel", /noopener/);
  const [popup] = await Promise.all([page.waitForEvent("popup"), open.click()]);
  expect(await popup.evaluate(() => window.opener)).toBeNull();
  expect(popup.url()).toBe("https://drive.google.com/file/d/abc");
});

test("PROF-041 rejected links", async ({ createUser }) => {
  const user = await createUser();
  const { page } = user;
  await openDrawer(page);
  const drawer = await opened(page);
  const field = drawer.getByLabel("RESUME LINK");
  const error = drawer.locator("#profile-resume-error");
  const notHttps = "Resume link must start with https://";
  const invalid = "Enter a valid link, for example https://drive.google.com/…";
  const bad: [string, string][] = [
    ["http://x.com", notHttps],
    ["x.com/cv", notHttps],
    ["javascript:alert(1)", notHttps],
    ["data:text/html,x", notHttps],
    ["https://", invalid],
    ["https:///path", invalid],
    ["https://?q=1", invalid],
    ["https://ex ample.com", invalid],
  ];

  for (const [i, [value, message]] of bad.entries()) {
    await field.fill(value);
    // Nothing is said while typing, before the first time the field is left.
    if (i === 0) await expect(error).toHaveCount(0);
    await field.blur();
    await expect(error, value).toHaveText(message);
    await expect(saveButton(drawer), value).toBeDisabled();
  }
  expect((await getProfile(user.id))?.resumeUrl).toBeNull();
});

test("PROF-042 link length", async ({ createUser }) => {
  const user = await createUser();
  const { page } = user;
  const link = (n: number) => `https://example.com/${"a".repeat(n - "https://example.com/".length)}`;

  // 1. 300 characters save.
  await openDrawer(page);
  let drawer = await opened(page);
  await drawer.getByLabel("RESUME LINK").fill(link(300));
  await saveButton(drawer).click();
  await expect(drawer).toBeHidden();
  expect((await getProfile(user.id))?.resumeUrl).toBe(link(300));

  // 2. 301 do not.
  drawer = await reopen(page);
  const field = drawer.getByLabel("RESUME LINK");
  await field.fill(link(301));
  await field.blur();
  await expect(drawer.locator("#profile-resume-error")).toHaveText("Resume link must be 300 characters or fewer");
  await expect(saveButton(drawer)).toBeDisabled();
  expect((await getProfile(user.id))?.resumeUrl).toBe(link(300));
});

test("PROF-043 resume link trim, case and clear", async ({ createUser }) => {
  const user = await createUser();
  const { page } = user;

  // 1. Spaces are dropped, the host is shown.
  await openDrawer(page);
  let drawer = await opened(page);
  await drawer.getByLabel("RESUME LINK").fill("  HTTPS://example.com/cv  ");
  await saveButton(drawer).click();
  await expect(drawer).toBeHidden();
  await expect(page.locator(".t30-resume-host")).toHaveText("example.com");
  expect((await getProfile(user.id))?.resumeUrl).toBe("HTTPS://example.com/cv");

  // 2. Cleared: "No resume linked", on the profile and publicly.
  drawer = await reopen(page);
  await drawer.getByLabel("RESUME LINK").fill("");
  await saveButton(drawer).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByText("No resume linked")).toBeVisible();
  expect((await getProfile(user.id))?.resumeUrl).toBeNull();
  await page.goto(`/v/${user.memberId}`);
  await expect(page.getByText(user.name!.toUpperCase()).first()).toBeVisible();
  await expect(page.locator(".t30-resume")).toHaveCount(0);
});

test("PROF-050 Back closes a clean drawer", async ({ createUser }) => {
  const { page } = await createUser();
  await page.goto("/");
  await openDrawer(page);
  const drawer = await opened(page);
  await drawerEntry(page, true);

  await page.goBack();
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL("/profile");
  await page.goBack();
  await expect(page).toHaveURL("/");
});

test("PROF-051 Back with changes", async ({ createUser }) => {
  const { page } = await createUser();
  await page.goto("/");
  await openDrawer(page);
  const drawer = await opened(page);
  await makeDirty(drawer);
  await drawerEntry(page, true);

  // 1 and 2. Back asks; a second Back asks again. Nothing is lost.
  for (let i = 0; i < 2; i++) {
    await page.goBack();
    await expect(page).toHaveURL("/profile");
    await expect(discardPrompt(page)).toBeVisible();
    await expect(drawer.getByLabel("HEADLINE")).toHaveValue("Unsaved headline");
    await drawerEntry(page, true);
  }

  // 3. Discard, then one Back leaves the page.
  await drawer.getByRole("button", { name: "Discard" }).click();
  await expect(drawer).toBeHidden();
  await drawerEntry(page, false);
  await page.goBack();
  await expect(page).toHaveURL("/");
});

test("PROF-052 no leftover history", async ({ createUser }) => {
  const { page } = await createUser();
  await page.goto("/");
  await openDrawer(page);
  let drawer = await opened(page);

  const routes: [string, (drawer: Locator) => Promise<void>][] = [
    ["✕", (d) => d.getByRole("button", { name: "Close" }).click()],
    ["Cancel", (d) => d.getByRole("button", { name: "Cancel", exact: true }).click()],
    ["Escape", () => page.keyboard.press("Escape")],
    ["save", (d) => saveButton(d).click()],
  ];
  for (let round = 0; round < 2; round++) {
    for (const [name, close] of routes) {
      if (round + name !== "0✕") drawer = await reopen(page);
      // Save needs a change; the others close a clean drawer.
      if (name === "save") await drawer.getByLabel("HEADLINE").fill(`Headline ${round}`);
      await close(drawer);
      await expect(drawer, `${name}, round ${round}`).toBeHidden();
      await drawerEntry(page, false);
    }
  }

  await page.goBack();
  await expect(page).toHaveURL("/");
});

test("PROF-053 Back under the sigil editor", async ({ createUser }) => {
  const { page } = await createUser();
  await page.goto("/");
  await openDrawer(page);
  const drawer = await opened(page);
  const editor = page.getByRole("dialog", { name: "Sigil customization" });

  // Clean, then with an unsaved edit: Back changes nothing either time.
  for (const dirty of [false, true]) {
    if (dirty) await makeDirty(drawer);
    await drawer.getByRole("button", { name: "Change sigil" }).click();
    await expect(editor).toHaveClass(/t30-show/);
    await drawerEntry(page, true);

    await page.goBack();
    await expect(page).toHaveURL("/profile");
    await expect(editor).toHaveClass(/t30-show/);
    await expect(drawer).toBeVisible();
    // Under the editor the drawer neither closes nor asks.
    await expect(discardPrompt(page)).toHaveCount(0);
    await drawerEntry(page, true);

    // Closing the editor returns to the drawer, edits intact.
    await editor.getByRole("button", { name: /CANCEL/ }).click();
    await expect(editor).not.toHaveClass(/t30-show/);
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole("button", { name: "Change sigil" })).toBeFocused();
    if (dirty) await expect(drawer.getByLabel("HEADLINE")).toHaveValue("Unsaved headline");
  }
});

test("PROF-060 premade sigil (SB-32)", async ({ createUser }) => {
  const user = await createUser();
  const { page } = user;
  await openDrawer(page);
  const drawer = await opened(page);
  const old = await cellsOf(page.locator(SIGIL));
  const next = PREMADE_SIGILS.find((premade) => premade.cells.join() !== old.join())!;

  await drawer.getByRole("button", { name: "Change sigil" }).click();
  const editor = page.getByRole("dialog", { name: "Sigil customization" });
  await editor.getByRole("button", { name: "PREMADE" }).click();
  const save = editor.getByRole("button", { name: /SAVE SIGIL/ });
  await expect(save).toBeDisabled();
  await editor.getByTitle(next.name, { exact: true }).click();
  await expect(save).toBeEnabled();
  await save.click();

  // The drawer, the panel and the card all show it.
  await expect.poll(() => cellsOf(page.locator(SIGIL))).toEqual(next.cells);
  await expect.poll(() => cellsOf(drawer.locator(".t30-mini-sigil i"))).toEqual(next.cells);
  await expect.poll(() => cellsOf(page.locator(".profile-identity .t30-mini-sigil i"))).toEqual(next.cells);
  await expect.poll(async () => (await getProfile(user.id))?.customSigil).toEqual(next.cells);
  // Focus is back on "Change sigil" (SB-32: it is not, because the button is disabled while the save runs).
  await expect.soft(drawer.getByRole("button", { name: "Change sigil" })).toBeFocused();

  await page.reload();
  await expect.poll(() => cellsOf(page.locator(SIGIL))).toEqual(next.cells);
  await expect.poll(() => cellsOf(page.locator(".profile-identity .t30-mini-sigil i"))).toEqual(next.cells);
});

/**
 * Records what the card renderer draws, so a PNG can be checked without reading pixels:
 * every text, and the sigil squares as 25 booleans.
 */
async function recordCard(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __texts: string[]; __sigil: boolean[] };
    w.__texts = [];
    w.__sigil = Array(25).fill(false);
    const proto = CanvasRenderingContext2D.prototype;
    const fillText = proto.fillText;
    proto.fillText = function (this: CanvasRenderingContext2D, text: string, ...rest: number[]) {
      w.__texts.push(String(text));
      return fillText.apply(this, [text, ...rest] as unknown as Parameters<typeof fillText>);
    } as typeof proto.fillText;
    const fillRect = proto.fillRect;
    proto.fillRect = function (this: CanvasRenderingContext2D, x: number, y: number, width: number, height: number) {
      // The sigil is 5 x 5 squares of 31 px, 34 px apart, from (55, 149).
      if (width === 31 && height === 31 && x >= 55 && x <= 191 && y >= 149 && y <= 285) {
        w.__sigil[Math.round((y - 149) / 34) * 5 + Math.round((x - 55) / 34)] = this.fillStyle === "rgba(233, 231, 224, 0.92)";
      }
      return fillRect.call(this, x, y, width, height);
    };
  });
}

/** Presses "Download Member Card" and reads what was drawn and the file. */
async function downloadCard(page: Page) {
  await page.evaluate(() => {
    (window as unknown as { __texts: string[] }).__texts = [];
  });
  const [download] = await Promise.all([page.waitForEvent("download"), page.locator(".profile-download").click()]);
  const file = await download.path();
  const { readFileSync } = await import("node:fs");
  const png = readFileSync(file);
  await expect(page.locator(".profile-download .t30-x")).toHaveText("PNG ↓");
  const drawn = await page.evaluate(() => {
    const w = window as unknown as { __texts: string[]; __sigil: boolean[] };
    return { texts: [...w.__texts], sigil: [...w.__sigil] };
  });
  return {
    filename: download.suggestedFilename(),
    width: png.readUInt32BE(16),
    height: png.readUInt32BE(20),
    signature: png.subarray(0, 8).toString("hex"),
    ...drawn,
  };
}

test("PROF-070 PNG download", async ({ memberPage, probationaryPage }) => {
  for (const [name, page] of [
    ["member", memberPage],
    ["probationary", probationaryPage],
  ] as const) {
    const profile = await getSavedProfile(name);
    await recordCard(page);
    await page.goto("/profile");
    await hydrated(page.locator(".profile-download"));
    await expect(page.locator(".t30-card .t30-c-name")).toHaveText(`E2E ${name.toUpperCase()}`);
    const card = await downloadCard(page);

    expect(card.filename, name).toBe(`tech30-${profile.memberId}.png`);
    expect(card.signature, name).toBe("89504e470d0a1a0a");
    expect([card.width, card.height], name).toEqual([760, 1080]);
    for (const shown of [
      `E2E ${name.toUpperCase()}`,
      `${BRAND_DOMAIN}/v/${profile.memberId}`,
      "CSE",
      "2",
      "Developer",
      profile.memberId!,
      String(profile.cohort),
    ]) {
      expect(card.texts, `${name}: ${shown}`).toContain(shown);
    }
    expect(card.sigil, `${name}: sigil`).toEqual(await cellsOf(page.locator(SIGIL)));
  }
});

test("PROF-071 PNG uses saved values", async ({ createUser }) => {
  const user = await createUser({ name: "Old Name" });
  const { page } = user;
  await recordCard(page);
  await page.goto("/profile");
  await hydrated(page.locator(".profile-download"));
  const before = await downloadCard(page);
  expect(before.texts).toContain("OLD NAME");
  let drawer = await reopen(page);

  // 1. An edit that is discarded does not reach the PNG.
  await drawer.getByLabel("NAME", { exact: true }).fill("Unsaved Name");
  await drawer.getByRole("button", { name: "Cancel", exact: true }).click();
  await drawer.getByRole("button", { name: "Discard" }).click();
  await expect(drawer).toBeHidden();
  const discarded = await downloadCard(page);
  expect(discarded.texts).toContain("OLD NAME");
  expect(discarded.texts).not.toContain("UNSAVED NAME");
  expect(discarded.sigil).toEqual(before.sigil);

  // 2. A saved name and sigil do. A second download works too.
  drawer = await reopen(page);
  await drawer.getByLabel("NAME", { exact: true }).fill("New Name");
  await saveButton(drawer).click();
  await expect(drawer).toBeHidden();
  const next = PREMADE_SIGILS.find((premade) => premade.cells.join() !== before.sigil.join())!;
  drawer = await reopen(page);
  await drawer.getByRole("button", { name: "Change sigil" }).click();
  const editor = page.getByRole("dialog", { name: "Sigil customization" });
  await editor.getByTitle(next.name, { exact: true }).click();
  await editor.getByRole("button", { name: /SAVE SIGIL/ }).click();
  await expect.poll(async () => (await getProfile(user.id))?.customSigil).toEqual(next.cells);
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();

  for (let i = 0; i < 2; i++) {
    const saved = await downloadCard(page);
    expect(saved.texts, `download ${i + 1}`).toContain("NEW NAME");
    expect(saved.texts, `download ${i + 1}`).not.toContain("OLD NAME");
    expect(saved.sigil, `download ${i + 1}`).toEqual(next.cells);
    expect(saved.width).toBe(760);
  }
});

test("PROF-083 bad request bodies", async ({ createUser }) => {
  const user = await createUser({ headline: "Before", bio: "A summary", links: ["https://example.com/a"] });
  const api = await user.api();
  const snapshot = async () => ({ ...(await getProfile(user.id))! });
  const before = await snapshot();

  // 1. Wrong type, not JSON, too large.
  expect((await api.call("PATCH", "/api/profile", { text: '{"headline":"x"}', contentType: "text/plain" })).status).toBe(415);
  // A Buffer: given a string, Playwright would wrap it as a JSON string, which is valid JSON.
  const notJson = await api.context.fetch("/api/profile", {
    method: "PATCH",
    headers: { origin: BASE_URL, "x-real-ip": api.ip, "content-type": "application/json" },
    data: Buffer.from("{not json"),
  });
  expect(notJson.status()).toBe(400);
  expect((await api.patch("/api/profile", { headline: "x".repeat(20_000) })).status).toBe(413);

  // 2. Values the schema refuses.
  const refused: Record<string, unknown>[] = [
    { name: null },
    { year: 0 },
    { year: 6 },
    { links: Array.from({ length: 4 }, (_, i) => `https://example.com/${i}`) },
    { interests: Array.from({ length: 11 }, (_, i) => `interest ${i}`) },
    { interests: ["x".repeat(31)] },
    { custom_sigil: Array(24).fill(true) },
  ];
  for (const body of refused) {
    const result = await api.patch("/api/profile", body);
    expect(result.status, JSON.stringify(body).slice(0, 60)).toBe(422);
  }
  expect(await snapshot()).toEqual(before);
  await api.dispose();
});

// --- Onboarding, tranche 5 ---

test("ONB-002 complete profile skips onboarding", async ({ memberPage: page }) => {
  await page.goto("/onboarding");
  await expect(page).toHaveURL("/profile");
});

test("ONB-003 skip", async ({ createUser }) => {
  const user = await createUser(incomplete);
  const { page } = user;
  await openOnboarding(page);
  await page.getByRole("button", { name: "Skip for now" }).click();

  // Opens the profile, nothing changed.
  await expect(page).toHaveURL("/profile");
  expect(await getProfile(user.id)).toMatchObject({ name: BEFORE, branch: null, year: null, role: null });

  // Still incomplete: onboarding shows again.
  const name = await openOnboarding(page);
  await expect(page).toHaveURL("/onboarding");
  await expect(name).toBeVisible();
});

test("ONB-004 only a name", async ({ createUser }) => {
  const user = await createUser(incomplete);
  const { page } = user;
  const name = await openOnboarding(page);
  await name.fill("Only A Name");
  await page.getByRole("button", { name: "ENTER THE NETWORK →" }).click();

  await expect(page).toHaveURL("/profile");
  await expect(page.locator(".profile-name")).toHaveText("Only A Name");
  for (const key of ["BRANCH", "YEAR", "ROLE"]) {
    await expect(page.locator(".profile-tags"), key).toContainText(new RegExp(`${key}\\s+—`));
  }
  expect(await getProfile(user.id)).toMatchObject({ name: "Only A Name", branch: null, year: null, role: null });
});

test("ONB-009 save failure", async ({ createUser }) => {
  const user = await createUser(incomplete);
  const { page } = user;
  const name = await openOnboarding(page);
  await name.fill("Kept Entry");
  await page.getByRole("button", { name: "CSE", exact: true }).click();
  const submit = page.getByRole("button", { name: "ENTER THE NETWORK →" });
  const patch = (route: Route) => route.request().method() === "PATCH";

  // 1. The network fails.
  const down = (route: Route) => (patch(route) ? route.abort("failed") : route.fallback());
  await page.route("**/api/profile", down);
  await submit.click();
  await expect(page.getByText("Network fault. Try again.")).toBeVisible();
  await expect(name).toHaveValue("Kept Entry");
  // The chip has no aria-pressed: a chosen one has the light background.
  const chip = page.getByRole("button", { name: "CSE", exact: true });
  await expect(chip).toHaveCSS("background-color", "rgb(233, 231, 224)");
  await expect(submit).toBeEnabled();
  await page.unroute("**/api/profile", down);

  // 2. The server answers with an error.
  const broken = (route: Route) =>
    patch(route)
      ? route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ data: null, error: { code: "internal_error", message: "The server said no." } }),
        })
      : route.fallback();
  await page.route("**/api/profile", broken);
  await submit.click();
  await expect(page.getByText("The server said no.")).toBeVisible();
  await expect(name).toHaveValue("Kept Entry");
  await expect(chip).toHaveCSS("background-color", "rgb(233, 231, 224)");
  await expect(submit).toBeEnabled();
  await page.unroute("**/api/profile", broken);

  expect((await getProfile(user.id))?.name).toBe(BEFORE);
  // And it works again once the network is back.
  await submit.click();
  await expect(page).toHaveURL("/profile");
  expect(await getProfile(user.id)).toMatchObject({ name: "Kept Entry", branch: "CSE" });
});
