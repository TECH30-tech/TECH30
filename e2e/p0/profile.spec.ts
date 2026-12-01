import { getProfile, getSavedProfile } from "../db";
import { chars, BRAND_DOMAIN } from "../flows";
import { expect, test } from "../fixtures";

const YEAR = String(new Date().getFullYear());

test("ONB-001 complete onboarding", async ({ createUser }) => {
  const user = await createUser({ status: "probationary", branch: null, year: null, role: null });
  const { page } = user;
  await page.goto("/onboarding");
  await page.getByPlaceholder("YOUR DESIGNATION").fill("Ada Lovelace");
  await page.getByRole("button", { name: "CSE", exact: true }).click();
  await page.getByRole("button", { name: "2ND", exact: true }).click();
  await page.getByRole("button", { name: "WEB DEV", exact: true }).click();

  // Hold the save so the busy label can be seen.
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/profile", async (route) => {
    if (route.request().method() === "PATCH") await held;
    await route.fallback();
  });
  await page.getByRole("button", { name: "ENTER THE NETWORK →" }).click();
  await expect(page.getByRole("button", { name: "TRANSMITTING…" })).toBeVisible();
  release();

  await expect(page).toHaveURL("/profile");
  await expect(page.locator(".profile-name")).toHaveText("Ada Lovelace");
  await expect(page.locator(".profile-tags")).toContainText(/BRANCH\s+CSE/);
  await expect(page.locator(".profile-tags")).toContainText(/YEAR\s+2/);
  await expect(page.locator(".profile-tags")).toContainText(/ROLE\s+WEB DEV/);
  const saved = await getProfile(user.id);
  expect(saved).toMatchObject({ name: "Ada Lovelace", branch: "CSE", year: 2, role: "WEB DEV" });
});

test("PROF-001 member view", async ({ memberPage: page }) => {
  const member = await getSavedProfile("member");
  const handle = `${BRAND_DOMAIN}/v/${member.memberId}`;
  await page.goto("/profile");
  await expect(page.getByRole("heading", { name: "YOU'RE IN." })).toBeVisible();

  const card = page.locator(".t30-card");
  await expect(card.locator(".t30-c-name")).toHaveText("E2E MEMBER");
  await expect(card.locator(".t30-c-handle")).toHaveText(handle);
  await expect(card.locator(".t30-c-field").filter({ hasText: "BRANCH" })).toContainText("CSE");
  await expect(card.locator(".t30-c-field").filter({ hasText: "YEAR" })).toContainText("2");
  await expect(card.locator(".t30-c-field").filter({ hasText: "ROLE" })).toContainText("Developer");
  await expect(card.locator(".t30-c-field").filter({ hasText: "MEMBER ID" })).toContainText(member.memberId!);
  await expect(card.locator(".t30-c-field").filter({ hasText: "COHORT" })).toContainText(/\d{4}/);
  await expect(card.locator(".t30-c-meta")).toContainText(/ISSUE\s*\S/);
  await expect(card.locator(".t30-c-meta")).not.toContainText("—");

  const tile = (name: string) => page.locator(".profile-tile").filter({ has: page.getByText(name, { exact: true }) });
  await expect(tile("Status")).toContainText("MEMBER");
  await expect(tile("Cohort")).toContainText(YEAR);
  await expect(tile("Member ID")).toContainText(member.memberId!);
  await expect(tile("Handle")).toContainText(handle);
  // Card and tiles show the same member ID.
  await expect(card).toContainText(member.memberId!);

  const panel = page.locator(".profile-node");
  await expect(panel.locator(".profile-name")).toHaveText("E2E member");
  await expect(panel).toContainText("No headline yet");
  await expect(panel).toContainText("Add a professional summary. Use Customize to write one.");
  await expect(panel.locator(".profile-tags")).toContainText(/BRANCH\s+CSE/);
  await expect(panel.locator(".profile-tags")).toContainText(/YEAR\s+2/);
  await expect(panel.locator(".profile-tags")).toContainText(/ROLE\s+Developer/);
  await expect(panel).toContainText("No resume linked");
  await expect(page.locator("main input, main textarea, main select")).toHaveCount(0);
});

test("PROF-003 pending view", async ({ pendingPage: page }) => {
  const pending = await getSavedProfile("pending");
  await page.goto("/profile");
  await expect(page.getByText("Standing By")).toBeVisible();
  await expect(page.getByText("Your account is pending approval.")).toBeVisible();
  await expect(page.locator(".t30-card")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /customize|download/i })).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(pending.memberId!);
});

test("PROF-010 open and save", async ({ createUser }) => {
  const user = await createUser({ headline: "Old headline", bio: "Old summary" });
  const { page } = user;
  await page.goto("/profile");
  await page.getByRole("button", { name: "Customize" }).click();

  const drawer = page.getByRole("dialog");
  await expect(drawer.getByRole("heading", { name: "// EDITING NODE" })).toBeVisible();
  await expect(drawer.getByLabel("NAME", { exact: true })).toBeFocused();
  await expect(drawer.getByLabel("NAME", { exact: true })).toHaveValue(user.name!);
  await expect(drawer.getByLabel("HEADLINE")).toHaveValue("Old headline");
  await expect(drawer.getByLabel("PROFESSIONAL SUMMARY")).toHaveValue("Old summary");
  const save = drawer.getByRole("button", { name: "Save node" });
  await expect(save).toBeDisabled();

  await drawer.getByLabel("NAME", { exact: true }).fill("Grace Hopper");
  await expect(drawer.getByText("Unsaved changes")).toBeVisible();
  await expect(save).toBeEnabled();
  await drawer.getByLabel("HEADLINE").fill("Compiler person");
  await drawer.getByLabel("PROFESSIONAL SUMMARY").fill("First line\nSecond line");
  await drawer.getByRole("button", { name: "IT", exact: true }).click();
  await drawer.getByRole("button", { name: "3RD", exact: true }).click();
  await drawer.getByLabel("ROLE").selectOption("CLOUD");

  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/profile", async (route) => {
    if (route.request().method() === "PATCH") await held;
    await route.fallback();
  });
  await save.click();
  await expect(drawer.getByText("Saving…")).toBeVisible();
  release();

  await expect(drawer).toBeHidden();
  await expect(page.getByRole("button", { name: "Customize" })).toBeFocused();
  const panel = page.locator(".profile-node");
  const check = async () => {
    await expect(panel.locator(".profile-name")).toHaveText("Grace Hopper");
    await expect(panel.locator(".profile-headline")).toHaveText("Compiler person");
    await expect(panel).toContainText("First line");
    await expect(panel).toContainText("Second line");
    await expect(panel.locator(".profile-tags")).toContainText(/BRANCH\s+IT/);
    await expect(panel.locator(".profile-tags")).toContainText(/YEAR\s+3/);
    await expect(panel.locator(".profile-tags")).toContainText(/ROLE\s+CLOUD/);
  };
  await check();
  await expect(page.locator(".t30-card .t30-c-name")).toHaveText("GRACE HOPPER");
  await page.reload();
  await check();
  expect(await getProfile(user.id)).toMatchObject({
    name: "Grace Hopper",
    headline: "Compiler person",
    bio: "First line\nSecond line",
    branch: "IT",
    year: 3,
    role: "CLOUD",
  });
});

test("PROF-032 summary limit enforced by the API", async ({ createUser }) => {
  const user = await createUser({ bio: "Before" });
  const api = await user.api();
  const tooLong = await api.patch("/api/profile", { bio: chars(601) });
  expect(tooLong.status).toBe(422);
  expect(tooLong.body.error.message).toBe("Professional summary must be 600 characters or fewer");
  expect((await getProfile(user.id))?.bio).toBe("Before");

  const body = chars(600);
  const padded = await api.patch("/api/profile", { bio: `  ${body}  ` });
  expect(padded.status).toBe(200);
  expect((await getProfile(user.id))?.bio).toBe(body);
  await api.dispose();
});

test("PROF-044 API resume rules", async ({ createUser }) => {
  const valid = "https://drive.google.com/file/d/abc";
  const user = await createUser({ resumeUrl: valid, headline: "Keep me" });
  const api = await user.api();
  const resume = async () => (await getProfile(user.id))?.resumeUrl;

  for (const bad of [
    "http://x.com",
    "x.com/cv",
    "javascript:alert(1)",
    "data:text/html,x",
    "https://",
    "https:///path",
    "https://?q=1",
    "https://ex ample.com",
  ]) {
    const result = await api.patch("/api/profile", { resume_url: bad });
    expect(result.status, bad).toBe(422);
    expect(await resume(), bad).toBe(valid);
  }

  // A missing key keeps it.
  expect((await api.patch("/api/profile", { headline: "Still here" })).status).toBe(200);
  expect(await resume()).toBe(valid);
  // "" and null clear it.
  expect((await api.patch("/api/profile", { resume_url: "" })).status).toBe(200);
  expect(await resume()).toBeNull();
  expect((await api.patch("/api/profile", { resume_url: valid })).status).toBe(200);
  expect((await api.patch("/api/profile", { resume_url: null })).status).toBe(200);
  expect(await resume()).toBeNull();
  await api.dispose();
});

test("PROF-045 unsafe stored resume link is not shown", async ({ createUser, page: visitor }) => {
  const user = await createUser({ resumeUrl: "javascript:alert(1)" });
  const { page } = user;
  await page.goto("/profile");
  await expect(page.getByRole("heading", { name: "YOU'RE IN." })).toBeVisible();
  await expect(page.locator(".t30-resume")).toHaveCount(0);
  await expect(page.locator('a[href^="javascript:"]')).toHaveCount(0);
  await expect(page.locator(".profile-node")).toContainText("No resume linked");

  await visitor.goto(`/v/${user.memberId}`);
  await expect(visitor.getByText("PUBLIC NODE")).toBeVisible();
  await expect(visitor.locator(".t30-resume")).toHaveCount(0);
  await expect(visitor.locator('a[href^="javascript:"]')).toHaveCount(0);
});

test("PROF-081 protected fields cannot be set", async ({ createUser }) => {
  const user = await createUser({ status: "pending" });
  const other = await createUser();
  const before = await getProfile(user.id);
  const otherBefore = await getProfile(other.id);
  const api = await user.api();
  await api.patch("/api/profile", {
    status: "member",
    is_admin: true,
    isAdmin: true,
    isOwner: true,
    is_owner: true,
    membership_id: "T30-HACK-0001",
    email: "someone-else@e2e.test",
    id: other.id,
  });
  await api.dispose();

  const after = await getProfile(user.id);
  expect(after).toMatchObject({
    status: "pending",
    isAdmin: false,
    isOwner: false,
    memberId: before!.memberId,
    email: before!.email,
    id: user.id,
  });
  expect(await getProfile(other.id)).toEqual(otherBefore);
});

test("PROF-082 cross-origin write", async ({ createUser }) => {
  const user = await createUser({ headline: "Original" });
  const api = await user.api();
  for (const origin of ["https://evil.example", null]) {
    const result = await api.patch("/api/profile", { headline: "Hacked" }, { origin });
    expect(result.status, String(origin)).toBe(403);
    expect(result.body.error.message).toBe("Cross-origin request rejected");
    expect((await getProfile(user.id))?.headline).toBe("Original");
  }
  await api.dispose();
});
