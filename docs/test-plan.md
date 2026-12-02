# TECH30 test plan

Written from the source on `tests/playwright`. The app was not run, so every open "Suspected bug" is unconfirmed until its case fails. SB-05 is fixed on `main` and merged into this branch.

**Priority:** P0 = authentication and redirects, permission boundaries (who can see or do what), data integrity (saves that must persist or must be rejected), or a main user flow. Only the strongest cases get P0. P1 = other feature behaviour. P2 = edge, copy, polish.

**Expected results** describe the sensible behaviour. A case tagged `SB-nn` is expected to fail today; see [Suspected bugs](#suspected-bugs).

## Change log

- 2026-12-01: the `/apply` UI was tidied on purpose in PR #5; APPLY-001 and GH-001 were updated to match.
- 2026-12-02: corrected the Test setup row for per-account rate limits: repo checks allow a burst of 5, then 10 a minute; the 30 is the separate GitHub budget (found while writing GH-020).
- 2026-12-02: added SB-32 (focus is not returned to "Change sigil" after saving a sigil), found by PROF-060.
- 2026-12-02: SB-32 is fixed by commit ea3a1db.
- 2026-12-02: P1 tranche 3 implemented GH-002, 003, 010 to 014, 016, 017, 019, 020 and 021 (`e2e/p1/github.spec.ts`). No case added. Found while writing GH-020: the Test setup row "Per-account rate limits" says about 30 repo checks, but `POST /api/apply/repo-check` allows a burst of 5, then 10 a minute (`limitAccount('repo-check', …, { rpm: 10, burst: 5 })`); the 30 is the separate GitHub budget (`limitGitHubUse`, burst 30, then 1 a minute). Tests that send more than 5 checks use a second user. The row was corrected in tranche 4.
- 2026-12-02: ADM-014 cannot prove that an award refreshes the leaderboard cache on the dev server, which the E2E suite uses: the cache has no effect there. It needs a production build.
- 2026-12-02: the onboarding chips have no `aria-pressed` (an accessibility observation, not a bug). ONB-009 checks the selected chip by its background colour.

## Test setup

**Existing users** (local Supabase, saved sessions): `member`, `probationary`, `pending`, `admin` (status member, admin). Each is named `E2E <user>`, with branch CSE, year 2, role `Developer`, a member ID, no avatar, no resume, no summary. "Logged out" means a fresh browser context.

**Base URL:** `http://localhost:3100`. **Same origin** means the header `Origin: http://localhost:3100`. API cases that write must send it unless the case says otherwise.

**API envelope:** success is `{ data, error: null, request_id }`. Failure is `{ data: null, error: { code, message }, request_id }`.

**GitHub:** each test registers a new repository with one outcome and, to link, chooses a fake account first.

### Build these first

**1. Owner user**

- Add `owner` to `e2e/users.ts`: status member, `isAdmin` true, `isOwner` true. Add an `ownerPage` fixture.
- Cases that need a second owner create one with the factory (helper 3).

**2. Database helper** (`e2e/db.ts`)

It must refuse to run unless the existing local-environment check passes. It needs to:

- read a profile and a submission, for assertions;
- change a profile: status, admin and owner flags, blank branch, year and role, year 5, old cohort, unsafe resume link;
- delete a profile row while keeping its session;
- open, close and remove the apply cycle, and restore cycle 1 with a deadline 30 days ahead;
- delete a user's submission;
- add many members, add backdated points, and delete all points;
- add communities, community memberships and community scores.

**3. Throwaway-user factory**

- `createUser({ status, isAdmin, isOwner, ...profile })` returns the ID, email, member ID and a signed-in browser context.
- Each user gets a unique email ending `@e2e.test`, a profile and a saved session. `saveSession` currently accepts only the fixed user names, so widen it.
- The fixture deletes the auth user and profile after the test, also when it fails.
- Use a new user for every test that submits an application, hits an account rate limit, changes status or admin rights, deletes an account, signs out, needs an incomplete profile, or is checked in a cached list (give it a unique name).

**4. State reset**

| State | How to reset |
|---|---|
| Database, start of run | Existing global setup truncates all tables. Extend it to delete every `@e2e.test` auth user, so leftover throwaway users do not pile up. |
| Shared users | Do not change them. Use a throwaway user. |
| Submissions | A new user per test. One submission per user and per GitHub account per cycle, so a retry also needs a new user and a new fake account. |
| Apply cycle | Restore cycle 1 in teardown after any change. |
| `/members` and `/leaderboard` cache (up to 60 s) | `refreshCache()`: save any profile through `PATCH /api/profile` after direct database writes. Do the same after teardown deletes users or points. |
| Leaderboard totals | Delete all points before each leaderboard case. |
| Per-address rate limits | `uniqueIp()`: a new `x-real-ip` value per test, added only to requests to the app. |
| Per-account rate limits | A new user. They live in server memory; `POST /api/apply/repo-check` allows a burst of 5, then 10 a minute per account. Together with submits, an account also has a GitHub budget of 30, then 1 a minute. |
| Sessions after sign out | Sign out revokes all of that user's sessions. A throwaway user needs no restore. |

Cases that need the database unreachable (GEN-007, part of API-001) have no helper. Run them by hand.

## Contents

[Site-wide](#site-wide-gen) · [Auth](#login-and-redirects-auth) · [Onboarding](#onboarding-onb) · [Profile](#profile-prof) · [Public profile](#public-profile-pub) · [Members](#members-mem) · [Leaderboard](#leaderboard-lb) · [Apply](#apply-apply) · [GitHub](#github-linking-and-repo-check-gh) · [Admin](#admin-adm) · [Other APIs](#other-apis-api) · [Rate limits](#rate-limits-rate) · [Not testable](#not-testable) · [Suspected bugs](#suspected-bugs) · [Coverage](#coverage)

---

## Site-wide (GEN)

### GEN-001 · P1 · Home, logged out
**User:** logged out.
1. Open `/`.

**Expected:** The headline settles on "TECH30 IS NOW LIVE". A "CONTINUE WITH GOOGLE →" button shows with "SIGN IN TO ENTER". The nav shows "Sign In". The channels list shows Members, Global L. and Apply as OPEN; Hall of Fame, Community, Tech30 and Games as LOCKED.

### GEN-002 · P1 · Home, signed in
**User:** member.
1. Open `/`.
2. Press "ENTER →".

**Expected:** The page shows "ENTER →" and "WELCOME BACK" (with a first name if the account has one), and no Google button. ENTER opens `/profile`.

### GEN-003 · P2 · Home channels navigate; locked ones do not
**User:** logged out.
1. On `/`, press each OPEN channel and return.
2. Press each LOCKED channel.

**Expected:** Open channels go to `/members`, `/leaderboard` and `/apply` (which sends a logged-out visitor to login). Locked ones do nothing.

### GEN-004 · P1 · Locked nav tabs
**User:** member.
1. Open `/members`.
2. Hover, then click, each locked tab.

**Expected:** Each shows "ACCESS LOCKED" and does not navigate.

### GEN-005 · P1 · Profile menu
**User:** member, then admin.
1. Open `/profile` and open the avatar menu.
2. Repeat as admin.
3. Click outside the menu.

**Expected:** Both see "View Credential", "Settings LOCKED", "Preferences LOCKED" and "Sign Out". Only the admin sees "Admin". Locked entries do nothing. An outside click closes the menu.

### GEN-006 · P2 · Unknown page
**User:** logged out.
1. Open `/does-not-exist`.

**Expected:** HTTP 404 with "404 // This page could not be found."

### GEN-007 · P1 · Server error screen
**User:** member. Database made unreachable after the app starts.
1. Open `/members?q=x`.
2. Restore the database and press "Try again".

**Expected:** "Something went wrong." with no stack trace or internal detail. Try again loads the page.

### GEN-008 · P2 · Reduced motion
**User:** member, browser set to reduce motion.
1. Visit `/`, `/members`, `/profile` and open the edit drawer.

**Expected:** All content is visible at once. No scan wipe, glitch, text scramble, trailing cursor, drawer slide or moving grain. (SB-16)

### GEN-009 · P1 · Security headers
**User:** logged out.
1. Request `/`, `/login` and `/members` and read the response headers.

**Expected:** `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`, and a `Content-Security-Policy` with a script nonce that differs on each request. No `X-Powered-By`. The browser console shows no CSP violations.

## Login and redirects (AUTH)

### AUTH-001 · P0 · Protected pages while logged out
**User:** logged out.
1. Open `/profile`.
2. Open `/onboarding`.
3. Open `/profile/anything`.

**Expected:** Each lands on `/login` with `redirectTo` set to the requested path (`/login?redirectTo=%2Fprofile` and so on). No member data appears at any point.

### AUTH-002 · P0 · Apply while logged out
**User:** logged out.
1. Open `/apply`.

**Expected:** Lands on `/login?redirectTo=/apply`.

### AUTH-003 · P1 · Admin while logged out
**User:** logged out.
1. Open `/admin`.

**Expected:** Lands on login with the return path `/admin` kept. No admin content. (SB-15)

### AUTH-004 · P1 · Login page
**User:** logged out.
1. Open `/login`.

**Expected:** "ESTABLISH SIGNAL", "One account. One channel. No passwords.", a "CONTINUE WITH GOOGLE" button, a link back to `/`, no password or email field, no error message.

### AUTH-005 · P1 · Login error messages
**User:** logged out.
1. Open `/login?error=<code>` for each code below.

**Expected:**

| Code | Message |
|---|---|
| `missing_code` | The sign-in link was incomplete. Try again. |
| `auth_callback` | Google sign-in failed. Try again. |
| `access_denied` | You cancelled the Google sign-in. |
| `provider_error` | Google returned an error. Try again later. |
| `no_session` | We couldn't create your session. Try again. |
| `profile_init` | We couldn't set up your profile. Try again. |
| `oauth_start` | Could not start Google sign-in. Try again. |
| `<script>x</script>` | Something went wrong. Try again. (the input is not shown) |

### AUTH-006 · P1 · Callback without a code
**User:** logged out.
1. Open `/api/auth/callback`.

**Expected:** Lands on `/login?error=missing_code`. No session is created.

### AUTH-007 · P0 · Callback with a forged code
**User:** logged out.
1. Open `/api/auth/callback?code=forged&next=https://evil.example`.

**Expected:** Lands on `/login?error=auth_callback` on this site. No session. Never leaves the site.

### AUTH-008 · P2 · Cancelled sign-in
**User:** logged out.
1. Open `/api/auth/callback?error=access_denied`.

**Expected:** Login page says "You cancelled the Google sign-in." (SB-09)

### AUTH-009 · P2 · Login while signed in
**User:** member.
1. Open `/login`.

**Expected:** Sent to `/profile`. (SB-15)

### AUTH-010 · P0 · Sign out
**User:** member.
1. On `/profile`, open the avatar menu and press "Sign Out".
2. Open `/profile`.

**Expected:** Step 1 lands on `/` with "Sign In" in the nav. Step 2 lands on `/login?redirectTo=%2Fprofile`. This is intended behaviour.

### AUTH-011 · P1 · Back after sign out
**User:** member.
1. Visit `/profile`, sign out.
2. Press browser Back.
3. Reload.

**Expected:** After the reload the visitor is on login. No profile data can be edited or saved after step 1.

### AUTH-012 · P1 · Sign out with a second tab
**User:** member with `/profile` open in two tabs.
1. Sign out in tab A.
2. In tab B, edit the headline and save.
3. Reload tab B.

**Expected:** The save fails or the tab returns to login. After reload, tab B is on login.

### AUTH-013 · P0 · API calls while logged out
**User:** logged out.
1. Call `GET` and `PATCH /api/profile`, `POST /api/membership/generate`, `GET` and `PUT /api/apply/draft`, `POST /api/apply/repo-check`, `POST /api/apply/submit`, `POST /api/communities`, `GET` and `POST /api/tickets`, `PATCH` and `DELETE /api/admin/members/<uuid>`, `PATCH .../admin`, `POST .../points`.

**Expected:** Every call returns 401 `unauthorized`. Nothing changes.

## Onboarding (ONB)

Precondition for ONB cases unless stated: a signed-in user whose branch, year and role are empty. E2E accounts have no Google name, so the Name field shows.

### ONB-001 · P0 · Complete onboarding
**User:** probationary, incomplete.
1. Open `/onboarding`.
2. Enter a name, pick a branch, year `2ND` and a role.
3. Press "ENTER THE NETWORK →".

**Expected:** Button shows "TRANSMITTING…", then `/profile` shows the saved name, branch, year 2 and role.

### ONB-002 · P1 · Complete profile skips onboarding
**User:** member (complete).
1. Open `/onboarding`.

**Expected:** Lands on `/profile`.

### ONB-003 · P1 · Skip
1. Open `/onboarding`.
2. Press "Skip for now".
3. Open `/onboarding` again.

**Expected:** Step 2 opens `/profile` with nothing changed. Step 3 shows onboarding again.

### ONB-004 · P1 · Only a name
1. Enter a name only and submit.

**Expected:** Saved. Lands on `/profile` with branch, year and role showing "—".

### ONB-005 · P1 · Empty or short name
1. Clear the name and submit.
2. Enter one letter and submit.
3. Enter spaces only and submit.

**Expected:** The page stays and shows a readable message that a name of at least 2 characters is needed. Nothing is saved. (SB-07, SB-08)

### ONB-006 · P1 · Name too long
1. Enter 101 characters and submit.

**Expected:** The field stops at 100, or a plain-language message says so. Nothing is saved. (SB-07)

### ONB-007 · P1 · Alumni
1. Pick year `ALUMNI`, submit.
2. Look at `/profile`.

**Expected:** The profile shows the user as alumni. (SB-01)

### ONB-008 · P2 · Chip toggle and prefill
**User:** incomplete user with branch `IT` already saved.
1. Open `/onboarding`; check the selection.
2. Click `IT` to clear it, submit.

**Expected:** `IT` is preselected. After submit the branch is empty. (SB-17)

### ONB-009 · P1 · Save failure
1. Block `PATCH /api/profile` (network failure) and submit.
2. Make it return an error and submit.

**Expected:** "Network fault. Try again." then the server's message. Entries are kept and the button is usable again.

### ONB-010 · P1 · Pending user
**User:** pending, incomplete.
1. Open `/onboarding`, save a name.

**Expected:** Saves and lands on the "Standing By" screen. Status stays pending.

## Profile (PROF)

### Read-only view

### PROF-001 · P0 · Member view
**User:** member.
1. Open `/profile`.

**Expected:** "YOU'RE IN." heading; membership card with name, handle `tech30.in/v/<memberId>` (configured domain), branch, year, role, member ID, cohort and issue date; tiles for Status `MEMBER`, Cohort, Member ID and Handle; summary panel with name, "No headline yet", "Add a professional summary. Use Customize to write one.", BRANCH/YEAR/ROLE and "No resume linked". No input fields. Card and tiles show the same member ID.

### PROF-002 · P1 · Probationary view
**User:** probationary.
1. Open `/profile`.

**Expected:** Same view with Status `PROBATIONARY`.

### PROF-003 · P0 · Pending view
**User:** pending.
1. Open `/profile`.

**Expected:** Only "Standing By" and "Your account is pending approval." No card, member ID, download or Customize.

### PROF-004 · P1 · Pending user can leave
**User:** pending.
1. On the waiting screen, look for a way to sign out or go home.

**Expected:** Both are available. (SB-03)

### PROF-005 · P1 · Cohort is fixed
**User:** member whose stored cohort is last year.
1. Open `/profile`. Download the card.

**Expected:** Tile, card and PNG show the stored cohort. (SB-02: automate as `test.fixme`.)

### PROF-006 · P2 · Copy handle
**User:** member, clipboard permission granted.
1. Press the copy button by Handle.
2. Repeat with clipboard access denied.

**Expected:** Step 1 copies `tech30.in/v/<memberId>`, shows "COPIED", then reverts after about 1.6 s. Step 2 does not claim "COPIED". (SB-18)

### PROF-007 · P2 · Long summary
**User:** member with a 600-character, multi-line summary.
1. View `/profile` at widths 1440, 1200 and 390.
2. Press "Show more", then "Show less".

**Expected:** Clamped to 3–6 lines by width, with line breaks kept. Show more reveals all text; Show less clamps again. A short summary has no button.

### PROF-008 · P1 · Signed-in user without a profile
**User:** valid session whose profile row was removed.
1. Open `/profile`.

**Expected:** A clear page offering to sign in again, not a dead-end 404. (SB-19)

### CUSTOMIZE drawer

### PROF-010 · P0 · Open and save
**User:** member.
1. Press "Customize".
2. Change name, headline, summary, branch, year, role. Save.
3. Reload.

**Expected:** Drawer "// EDITING NODE" opens with saved values and focus on Name. "SAVE NODE" is disabled until something changes; then "Unsaved changes" shows. Saving shows "Saving…", closes the drawer, returns focus to Customize, and updates panel and card. Values survive reload.

### PROF-011 · P1 · Cancel clean and dirty
1. Open the drawer, press Cancel.
2. Open, change the headline, press Cancel.
3. Press "Keep editing".
4. Press Cancel, then "Discard".

**Expected:** Step 1 closes at once. Step 2 asks "Discard changes?". Step 3 keeps the edit, focus on Cancel. Step 4 closes; the saved headline is unchanged, also after reopening.

### PROF-012 · P1 · Escape, ✕ and backdrop
1. With a clean drawer, close it by Escape, by ✕ and by clicking outside.
2. Make a change; try each again.

**Expected:** Clean: all three close. Dirty: Escape and ✕ ask to discard; an outside click does nothing.

### PROF-013 · P2 · Focus and background
1. Open the drawer. Tab and Shift+Tab through it.
2. Try to scroll and click the page behind.

**Expected:** Focus stays inside the drawer. The background does not scroll or react. Scrolling works again after closing.

### PROF-014 · P1 · Name required
1. Empty the name, save. Repeat with one letter.

**Expected:** Drawer stays open with "Name is required". Nothing saved.

### PROF-015 · P1 · Name and headline limits
1. Enter a 101-character name, save.
2. Enter a 121-character headline, save.
3. Retry at 100 and 120.

**Expected:** Over the limit: the field stops, or a plain-language message names the field and limit. At the limit: saved. (SB-07)

### PROF-016 · P1 · Clearing optional fields
1. With all fields filled, clear headline, summary and resume, deselect branch and year, set role to "—". Save and reload.

**Expected:** Each shows its empty state ("No headline yet", summary prompt, "No resume linked", "—").

### PROF-017 · P1 · Alumni
1. Select `ALUM`, save, reopen.

**Expected:** The panel shows alumni and `ALUM` stays selected. (SB-01)

### PROF-018 · P1 · Values outside the lists survive
**User:** member with role `Developer` (seeded); second run with year 5.
1. Change only the headline and save.

**Expected:** Role stays `Developer` and year stays 5. (SB-01 for year 5)

### PROF-019 · P1 · Links
1. Add three links with `https://` addresses, save.
2. Check the public profile.
3. Remove one, add an empty row, save.

**Expected:** "+ Add link" disappears at three. All three appear publicly. Removed and empty rows are not saved.

### PROF-020 · P1 · Bad links
1. Save `http://example.com`, then `example.com`, then `javascript:alert(1)`, then a 201-character address.

**Expected:** Each is rejected in the drawer with a message that says which link and why. The drawer keeps the entries. Nothing saved. (SB-07)

### PROF-021 · P1 · Save failure and double submit
1. Make a change, block the network, save.
2. Restore, then delay the response and press Save repeatedly.

**Expected:** An error shows and edits remain. While saving, controls are locked, Escape and Back do nothing, and only one request is sent.

### PROF-022 · P1 · Leaving with unsaved changes
1. Make a change, then reload the page. Repeat by closing the tab.
2. Repeat with a clean drawer.

**Expected:** Dirty: the browser warns before leaving. Clean: no warning.

### Summary limit

### PROF-030 · P1 · 600 characters
1. In the drawer, enter exactly 600 characters. Save and reload.

**Expected:** Counter reads `600/600`. Saved in full.

### PROF-031 · P1 · Over 600 in the form
1. Type a 601st character.
2. Paste 800 characters into an empty field.

**Expected:** The field holds at most 600; the counter never exceeds `600/600`.

### PROF-032 · P0 · Limit enforced by the API
**User:** member.
1. `PATCH /api/profile` with `bio` of 601 characters.
2. Send 600 characters wrapped in spaces.

**Expected:** Step 1: 422, "Professional summary must be 600 characters or fewer", unchanged. Step 2: 200, stored trimmed.

### Resume link

### PROF-040 · P1 · Valid link
1. Enter `https://drive.google.com/file/d/abc`, save.

**Expected:** Panel shows a "Resume" bar with host `drive.google.com`. "Open" opens the link in a new tab with no opener.

### PROF-041 · P1 · Rejected links
1. Enter each, then leave the field: `http://x.com`, `x.com/cv`, `javascript:alert(1)`, `data:text/html,x`, `https://`, `https:///path`, `https://?q=1`, `https://ex ample.com`.

**Expected:** Non-https: "Resume link must start with https://". Others: "Enter a valid link, for example https://drive.google.com/…". Save is disabled. No message while still typing before the first blur.

### PROF-042 · P1 · Length
1. Enter a valid 300-character link; save.
2. Enter 301 characters and leave the field.

**Expected:** 300 saves. 301 shows "Resume link must be 300 characters or fewer".

### PROF-043 · P1 · Trim, case and clear
1. Save `  HTTPS://example.com/cv  `.
2. Clear the field and save.

**Expected:** Step 1 saves without the spaces and shows the host. Step 2 shows "No resume linked", also publicly.

### PROF-044 · P0 · API resume rules
1. `PATCH /api/profile` with each bad value from PROF-041.
2. Send `""`, then `null`, then a body without `resume_url`.

**Expected:** Bad values: 422, unchanged. `""` and `null` clear it. Omitting the key keeps it.

### PROF-045 · P0 · Unsafe stored link is not shown
**Pre:** database holds `javascript:alert(1)` as the resume link.
1. View `/profile` and the public profile.

**Expected:** No resume link is rendered. Pages load normally.

### Back button

### PROF-050 · P1 · Back closes a clean drawer
**Pre:** arrived at `/profile` from `/`.
1. Open the drawer. Press Back.
2. Press Back again.

**Expected:** First Back closes the drawer, still on `/profile`. Second returns to `/`.

### PROF-051 · P1 · Back with changes
1. Open, change a field, press Back.
2. Press Back again.
3. Press "Discard", then Back.

**Expected:** Steps 1–2 stay on `/profile` and ask "Discard changes?". Nothing is lost. Step 3 discards, then leaves the page with one Back.

### PROF-052 · P1 · No leftover history
1. Open and close the drawer by each route (✕, Cancel, Escape, save), several times.
2. Press Back once.

**Expected:** Leaves `/profile` on the first press.

### PROF-053 · P1 · Back under the sigil editor
1. Open the drawer, then "Change sigil". Press Back.

**Expected:** Nothing is lost and the page stays. Closing the editor returns to the drawer.

### PROF-054 · P2 · Forward after Back
1. Open the drawer, press Back, press Forward, press Back.

**Expected:** No broken state, no reopened unsaved data, and the user can still leave.

### Sigil

### PROF-060 · P1 · Premade sigil
1. Drawer → "Change sigil" → PREMADE.
2. Confirm "SAVE SIGIL →" is disabled, pick one, save. Reload.

**Expected:** Drawer, panel and card show the new sigil, and it persists. Focus returns to "Change sigil".

### PROF-061 · P2 · Generate, restore, cancel
1. GENERATE → REGENERATE → RESTORE DEFAULT.
2. Regenerate, then close by Cancel, ✕, Escape and outside click.

**Expected:** Restore shows the account's default pattern. Closing keeps the old sigil. Escape closes only the editor, not the drawer.

### PROF-062 · P1 · Sigil does not save other edits
1. Change the headline without saving. Save a new sigil. Press Cancel → Discard.

**Expected:** New sigil is saved; the headline is unchanged.

### PROF-063 · P1 · Sigil save failure
1. Block `PATCH /api/profile`, save a new sigil.

**Expected:** An error shows and the old sigil is displayed again. (SB-11)

### Download

### PROF-070 · P1 · PNG download
**User:** member, then probationary.
1. Press "Download Member Card".

**Expected:** Downloads `tech30-<memberId>.png`, 760×1080, showing the saved name, handle, branch, year, role, member ID, cohort and sigil. Button label returns to `PNG ↓`. Check the image visually or against a baseline.

### PROF-071 · P1 · PNG uses saved values
1. Edit the name, discard, download.
2. Save a new name and sigil, download.

**Expected:** First shows the old values, second the new ones. A second download also works.

### Profile API

### PROF-080 · P1 · Read own profile
**User:** member.
1. `GET /api/profile`.

**Expected:** 200, `Cache-Control: no-store`, `data.profile` (snake_case), `data.communities`, `data.membership`. Only this user's data.

### PROF-081 · P0 · Protected fields cannot be set
**User:** pending.
1. `PATCH /api/profile` with `status: "member"`, `is_admin: true`, `isOwner: true`, `membership_id`, `email`, another `id`.

**Expected:** No protected value changes. No other user changes.

### PROF-082 · P0 · Cross-origin write
**User:** member.
1. `PATCH /api/profile` with `Origin: https://evil.example`.
2. Send with no `Origin`.

**Expected:** 403 "Cross-origin request rejected". Unchanged.

### PROF-083 · P1 · Bad request bodies
1. `PATCH` as `text/plain`; invalid JSON; a body over 16 KB.
2. Send `name: null`, `year: 0`, `year: 6`, 4 links, 11 interests, a 31-character interest, a 24-cell sigil.

**Expected:** 415, 400, 413. Every item in step 2: 422. Unchanged.

### PROF-084 · P1 · Partial update
1. `PATCH` only `headline`. Then send `{}`.

**Expected:** 200. Only the headline changes; `{}` changes nothing visible.

### PROF-085 · P2 · Pending user editing
**User:** pending (access removed).
1. `PATCH /api/profile` with a new headline.

**Expected:** Succeeds and stays hidden from all public pages (current design; see Open question 1).

## Public profile (PUB)

### PUB-001 · P0 · Member
**User:** logged out. Target: member with headline, summary, 2 links, resume.
1. Open `/v/<memberId>`.

**Expected:** "PUBLIC NODE", name, headline, handle, branch, year, role, summary with line breaks, resume bar, links opening in new tabs, "COPY LINK", "MEMBER SINCE YYYY.MM.DD". No email. Page title `<name> // TECH30`.

### PUB-002 · P1 · Probationary
1. Open a probationary user's `/v/<memberId>`.

**Expected:** Same, labelled "PROBATIONARY NODE".

### PUB-003 · P0 · Pending is invisible
**User:** logged out, then the pending user, then admin.
1. Open the pending user's `/v/<memberId>`.
2. Inspect the page source and title.

**Expected:** The not-found page for all three. No name or other data anywhere.

### PUB-004 · P2 · Not-found status code
1. Request a pending ID and an unused ID.

**Expected:** HTTP 404. (SB-12)

### PUB-005 · P1 · Bad IDs
1. Open `/v/abc`, `/v/T30-XXXX`, `/v/<script>`, and an overlong ID.

**Expected:** Not-found page; no error screen.

### PUB-006 · P2 · Lowercase ID
1. Open a valid member ID in lowercase.

**Expected:** Shows the same profile. (SB-20)

### PUB-007 · P1 · Status changes apply at once
**User:** admin and logged out.
1. Open a member's public page.
2. Remove access; reload.
3. Approve again; reload.

**Expected:** Visible, then not found, then visible.

### PUB-008 · P1 · Long profile is fully readable
**Pre:** 600-character multi-line summary, resume, 3 long links, avatar.
1. Open at 1280×720 and 390×700.
2. Scroll to the bottom.

**Expected:** Top of the card, "COPY LINK" and the footer can all be reached. (SB-04)

### PUB-009 · P1 · Leaving the card
1. Click inside the card on plain text.
2. Click outside the card.
3. Return and press Escape.

**Expected:** Step 1 stays. Steps 2 and 3 go to `/members`.

### PUB-010 · P2 · Copy link
1. Press "COPY LINK" with clipboard permission, then without.

**Expected:** With permission the full page URL is copied and "COPIED" shows briefly. Without it, no false "COPIED". (SB-18)

### PUB-011 · P2 · Empty profile
**Target:** only a name.
1. Open the page.

**Expected:** No empty headings, dividers with missing content, "null" or "undefined".

### PUB-012 · P0 · Script injection
**Pre:** name, headline and summary contain `<img src=x onerror=alert(1)>`.
1. Open the public page, `/members` and `/leaderboard`.

**Expected:** Shown as text. Nothing runs.

### PUB-013 · P2 · Share image and metadata
1. Request `/v/<memberId>/opengraph-image` for member, probationary, pending and unknown IDs.
2. Check the page's social meta tags.

**Expected:** 1200×630 PNG. Member: name and handle. Probationary: also "PROBATIONARY". Pending and unknown: no name or handle. Meta description is the headline, else the summary.

### PUB-014 · P0 · Card API
**User:** logged out.
1. `GET /api/membership/<id>` for member and probationary.
2. For pending and unused IDs.
3. For `abc`.

**Expected:** Step 1: 200 with membership_id, name, branch, year, communities, interests, avatar_url, issued_at; no email or user ID. Step 2: 404 "Membership card not found". Step 3: 400.

## Members (MEM)

### MEM-001 · P0 · Directory
**User:** logged out.
1. Open `/members`.

**Expected:** "Members" and "Probationary" sections with counts, sorted by name, probationary rows badged. The header total equals both counts. The pending user and all emails are absent. Admin appears under Members.

### MEM-002 · P1 · Row opens profile
1. Click a row.

**Expected:** That person's `/v/<memberId>` opens.

### MEM-003 · P1 · Search
1. Search part of a name in a different case.
2. Search `zzzz`.
3. Search the pending user's name and a member's email.

**Expected:** Matches only; then "No nodes match these filters." Step 3 finds nothing.

### MEM-004 · P1 · Branch and year filters
1. Pick a branch chip, then a year chip, then search.
2. Click an active chip, then "Clear".

**Expected:** Filters combine and are reflected in the URL, counts and active chips. Each can be removed on its own. Chips list only values held by approved users.

### MEM-005 · P2 · Bad parameters
1. Open with `year=9`, `year=abc`, `page=abc`, `page=-1`, `page=999`, `q` of 500 characters, a repeated `q`.

**Expected:** No error. Invalid values are ignored; page falls back to 1 or the last page.

### MEM-006 · P1 · Pagination
**Pre:** 50 members, 3 probationary.
1. Page through Members with Next and Previous.

**Expected:** 24 per page, "Page n of 3", no duplicates or gaps, ends disabled. Paging Members does not change the Probationary list. (SB-21)

### MEM-007 · P1 · Filtering resets the page
**Pre:** enough rows for 2+ pages.
1. Go to page 2, then pick a filter.

**Expected:** Results start at page 1. (SB-10)

### MEM-008 · P1 · Freshness
1. Change a member's name on `/profile`.
2. Admin removes another member's access.
3. Reload `/members` after each.

**Expected:** Changes show on the next load.

### MEM-009 · P2 · Signed-in nav
**User:** admin, member, pending.
1. Open `/members` and the avatar menu.

**Expected:** All can view. Only admin has "Admin".

### MEM-010 · P2 · Sigil consistency
**Pre:** one member with no avatar and no custom sigil.
1. Compare their sigil on `/profile`, `/members` and `/leaderboard`.

**Expected:** Identical. (SB-14)

## Leaderboard (LB)

### LB-001 · P1 · Empty
**Pre:** no points.
1. Open `/leaderboard`.

**Expected:** "No points awarded yet."

### LB-002 · P1 · Ranking
**Pre:** admin awards points to several users, including two equal totals.
1. Open the page as a logged-out visitor.

**Expected:** Ordered by total, high to low. Ties share a rank and the next rank skips (1, 1, 3). Probationary rows badged. Rows link to public profiles. No emails.

### LB-003 · P1 · Sums, zero and negatives
1. Give one user +10 and +5, another +10 and −10, another −5.

**Expected:** First shows 15. Second is absent. Third shows −5 at the bottom.

### LB-004 · P1 · This month
**Pre:** awards before and after 00:00 on the 1st, India time.
1. Switch between "All time" and "This month".

**Expected:** Month counts only awards from that instant on. The active tab is marked and the heading matches. `?period=bogus` shows All time.

### LB-005 · P0 · Pending excluded
1. Give a user points, then remove their access. Reload page and API.

**Expected:** Absent, and others' ranks close up. Restoring access brings the points back.

### LB-006 · P1 · Your rank
**Pre:** more than 50 users with points; signed-in member is below 50th.
1. Open the page.

**Expected:** Top 50 plus a "Your rank" row with correct rank and points. No such row for users in the top 50, with zero points, pending, or logged out.

### LB-007 · P2 · Fifty rows
**Pre:** more than 50 scoring users, one with a net total of 0 inside the top 50 by order.
1. Count rows.

**Expected:** 50 non-zero rows. (SB-22)

### LB-008 · P1 · API
**User:** logged out.
1. `GET /api/leaderboard` and `?period=month`.

**Expected:** 200; at most 50 rows with member_id, name, avatar_url, branch, year, status, points, rank. No pending users, emails or user IDs. Matches the page.

### LB-009 · P1 · API bad queries
1. `?period=week`, `?foo=1`, `?period=all&period=month`, `?community=bad slug!`.
2. `?community=unknown`.

**Expected:** Repeated parameter: 400. Other invalid ones: 422. Unknown community: 200 with `[]`.

### LB-010 · P2 · Community scores
**Pre:** community score rows for a member and a pending user.
1. `GET /api/leaderboard?community=<slug>`.

**Expected:** Only the approved user, ranked, 20 rows at most.

## Apply (APPLY)

Preconditions unless stated: cycle 1 open, no submission for the user. Valid answers are 150–400 characters.

### APPLY-001 · P1 · First visit
**User:** member, GitHub not linked.
1. Open `/apply`.

**Expected:** "SUBMISSION // CYCLE 01", name and "CSE · YEAR 2 · <memberId>", "NOTHING SAVED YET", "LINK GITHUB", repository field disabled with no status row under it, both answer fields editable, SUBMIT disabled, "// to submit: link GitHub · …".

### APPLY-002 · P1 · Every status can apply
**User:** member, probationary, pending, admin.
1. Open `/apply`.

**Expected:** All see the form. Only admin has "Admin" in the menu.

### APPLY-003 · P0 · Draft autosave
1. Type in "YOUR PARTS". Wait 2 s. Reload.

**Expected:** "SAVING…" then "DRAFT SAVED HH:MM". Text is restored.

### APPLY-004 · P1 · Leaving before autosave fires
1. Type, and within 1 s navigate away (nav tab). Return.
2. Repeat using reload, and using the avatar menu's "View Credential".

**Expected:** The latest text is there each time.

### APPLY-005 · P1 · Counters
1. Enter 149, 150, 400 and 401 characters; also 150 spaces, and emoji.

**Expected:** Counter shows `n/400 · MIN 150`; over 400 shows "OVER BY 1, NOT SAVED". Surrounding spaces are not counted; one emoji counts as 1. SUBMIT is enabled only when both are 150–400.

### APPLY-006 · P1 · Unsaved content is flagged
1. Save a valid answer, then extend it past 400. Repeat by changing the repository field to `abc`.
2. Check the save indicator, then reload.

**Expected:** The indicator does not say the draft is saved while something on screen is not. (SB-13)

### APPLY-007 · P1 · Clearing
1. Clear a saved field, wait, reload.

**Expected:** It stays empty.

### APPLY-008 · P1 · Save failure and recovery
1. Make draft saves fail with 500. Type.
2. Restore.
3. Separately, make saves return 422.

**Expected:** "NOT SAVED // RETRYING", then saved within about 5 s without typing. For 422: "NOT SAVED". Text stays on screen.

### APPLY-009 · P0 · Submit with confirmation
**Pre:** GitHub linked, `verified` repo, two valid answers.
1. Press "SUBMIT →".
2. Wait 1 s, press "CONFIRM · FINAL".

**Expected:** Step 1 shows CONFIRM, CANCEL and the warning that submitting is final. Step 2 shows "CHECKING…", then "SUBMISSION RECEIVED" with an ID `T30-SUB-` plus 8 characters and "STATUS: SUBMITTED". Fields are read-only; no submit or relink. Repository facts shown.

### APPLY-010 · P1 · No accidental submit
1. Double-click SUBMIT.
2. Hold Enter on it.
3. Press Enter in the repository field.

**Expected:** Nothing is submitted.

### APPLY-011 · P1 · Cancel confirmation
1. Arm, press CANCEL. Arm, press Escape. Arm, edit a field.

**Expected:** Each returns to "SUBMIT →" without submitting.

### APPLY-012 · P1 · Submitted state persists
1. After submitting, reload and revisit.

**Expected:** Same ID and answers, read-only. Repository facts come from submit time even if the fake outcome changes.

### APPLY-013 · P1 · Submitted in another tab
**Pre:** two tabs, one submits.
1. In the other tab, type. Separately, try to submit.

**Expected:** It switches to the stored submission with "You have already submitted for this cycle." Stored data is unchanged.

### APPLY-014 · P1 · Closed
**Pre:** deadline in the past. Run with no draft and with a draft.
1. Open `/apply`.

**Expected:** "Applications are closed. Nothing was submitted." or "… This draft was not submitted." Fields read-only; no SUBMIT, LINK GITHUB or relink.

### APPLY-015 · P1 · Deadline passes mid-session
1. Open the form, close the cycle, then type. Repeat and press submit instead.

**Expected:** The closed message appears. Nothing is saved or submitted after the deadline.

### APPLY-016 · P2 · No cycle configured
**Pre:** no cycle row.
1. Open `/apply`.

**Expected:** "NO OPEN CYCLE" and the closed message. No footer text claiming it is open. (SB-23)

### APPLY-017 · P1 · Session ends mid-form
1. Clear cookies, type. Repeat and submit.

**Expected:** Sent to `/login?redirectTo=/apply`. Nothing is submitted.

### APPLY-018 · P1 · Submit-time failures
**Pre:** repo verified; then its outcome is changed before confirming.
1. Submit with each outcome.

**Expected:** Not submitted, answers kept, message shown:

| Outcome | Message | After |
|---|---|---|
| `not_found` | Repository not found, or it is private | repo marked ERROR, "CHECK AGAIN" |
| `private` | The repository must be public | same |
| `not_contributor` | Your GitHub account has no commits in this repository | same |
| `rate_limited` | GitHub is busy. Try again later. | can retry |
| `pending` (10) | GitHub is still preparing statistics. Try again shortly. | can retry |
| `server_error` | GitHub did not answer. Try again shortly. | can retry |

### APPLY-019 · P0 · One GitHub account, one submission
**Pre:** user A submitted with account X; user B links X.
1. B submits.

**Expected:** "This GitHub account already has a submission for this cycle". B keeps the draft.

### APPLY-020 · P0 · Draft API
**User:** member.
1. `GET /api/apply/draft`.
2. `PUT` with one field; then with `""`.
3. `PUT` with `status: "submitted"`, `cycle: 9`, `user_id` of someone else, `github_login`, `repo_snapshot`.

**Expected:** GET: open, cycle, deadline, own submission or null. PUT: only sent fields change; `""` clears. Protected fields are ignored; no other user's data changes.

### APPLY-021 · P1 · Draft API refusals
1. `PUT` with 401 characters, a null character, a bad URL, `text/plain`, over 16 KB.
2. `PUT` when closed, and when submitted.

**Expected:** 422, 422, 422, 415, 413; 403 `applications_closed`; 409 `already_submitted`.

### APPLY-022 · P0 · Submit API refusals
1. `POST /api/apply/submit` with answers of 149 characters, then a missing field.
2. Without a linked GitHub.
3. When closed; when already submitted.
4. With forged `status`, `github_login`, `stats`.

**Expected:** 422; 403 `github_not_linked`; 403 and 409; forged values are ignored in favour of server-checked ones.

### APPLY-023 · P1 · Cross-origin writes
**User:** member.
1. `PUT` draft, `POST` submit and `POST` repo-check with a foreign `Origin`, then none.

**Expected:** 403. Nothing changes.

### APPLY-024 · P1 · Bad live URL does not block the draft
1. Fill "YOUR PARTS" with valid text, then type `htt` in "LIVE PROJECT URL" before autosave fires. Wait for autosave.
2. Repeat with `http://x.com`.

**Expected:** The "YOUR PARTS" text is stored. (SB-29)

### APPLY-025 · P1 · Stale page does not overwrite newer saved text
1. Type text A in "YOUR PARTS" and wait until it is saved.
2. Type text B and reload at once, before autosave fires. Wait until B is stored.
3. Type text C in the field and wait for autosave.

**Expected:** C replaces B only if the page had shown B. Otherwise B stays stored. (SB-30)

## GitHub linking and repo check (GH)

### GH-001 · P0 · Link
**Pre:** fake account chosen.
1. On `/apply`, press "LINK GITHUB".

**Expected:** Returns to `/apply` with "GitHub linked.", "linked as <login> · relink", repository field enabled. URL has no `?github=`. The message is gone after reload; the link persists.

### GH-002 · P1 · Relink
1. Choose another fake account; press "relink".

**Expected:** The new login shows.

### GH-003 · P1 · Link keeps the draft
1. Type an answer and immediately press "LINK GITHUB".

**Expected:** The text is there after returning.

### GH-004 · P0 · Bad or missing state
**User:** member.
1. Open `/api/github/callback?code=x&state=wrong`.
2. Open it with no state.
3. Replay a callback URL that already succeeded.
4. Use user A's callback URL as user B.

**Expected:** `/apply` with "The GitHub link expired. Try again." No account is linked or changed.

### GH-005 · P1 · Logged out
**User:** logged out.
1. Open `/api/github/link` and `/api/github/callback`.

**Expected:** Both land on `/login?redirectTo=/apply`.

### GH-006 · P2 · Notices
1. Open `/apply?github=<value>` for `denied`, `state`, `failed`, `unavailable`, `rate_limited`, `bogus`, `__proto__`.

**Expected:** "You cancelled the GitHub link.", "The GitHub link expired. Try again.", "GitHub could not be linked. Try again.", "GitHub linking is not configured yet.", "Too many attempts. Try again shortly.", then no notice for the last two.

### GH-010 · P1 · Verified
**Pre for GH-010 to GH-021:** GitHub linked.
1. Enter a `verified` repo and wait.

**Expected:** "CHECKING" then "VERIFIED · You have commits in this repository." COMMITS 120, CONTRIBUTORS 2, LANGUAGES `TypeScript 90% · CSS 10%`, a relative LAST COMMIT, share `30 / 120 · 25%`, no fork banner.

### GH-011 · P1 · Fork
1. Enter a `fork` repo.

**Expected:** Verified, with "FORK · this repository is a fork owned by t30-e2e". Submitting is allowed and the banner stays.

### GH-012 · P1 · Private
1. Enter a `private` repo.

**Expected:** "ERROR · This repository is private. Make it public." SUBMIT disabled.

### GH-013 · P1 · Not found
1. Enter a `not_found` repo.

**Expected:** "Repository not found, or it is private." SUBMIT disabled.

### GH-014 · P1 · Not a contributor
1. Enter a `not_contributor` repo.

**Expected:** "Your GitHub account has no commits in this repository." SUBMIT disabled.

### GH-015 · P2 · Empty repository
1. Enter an `empty` repo.

**Expected:** Refused, with a message saying the repository has no commits. (SB-24)

### GH-016 · P1 · GitHub rate limit
1. Enter a `rate_limited` repo.

**Expected:** "GitHub is busy. Try again in 60 s." with "CHECK AGAIN". SUBMIT disabled.

### GH-017 · P1 · Statistics pending, short and long
1. Enter a `pending` repo with 1 pending answer.
2. With 5.

**Expected:** Step 1 verifies after a short wait. Step 2 shows "CHECKING · GitHub is preparing statistics." and verifies by itself about 10 s later.

### GH-018 · P2 · Statistics never ready
1. Enter a `pending` repo with 100.

**Expected:** After about a minute or more, "GitHub is preparing statistics. Try again in a few minutes." with "CHECK AGAIN". Needs a long timeout.

### GH-019 · P1 · Server error and retry
1. Enter a `server_error` repo.
2. Change that repo to `verified` and press "CHECK AGAIN".

**Expected:** "GitHub did not answer. Try again shortly.", then verified.

### GH-020 · P1 · URL formats
1. Try `github.com/o/r`, with `https://`, trailing `/`, `.git`.
2. Try `abc`, `http://github.com/o/r`, `gitlab.com/o/r`, `github.com/o`, `github.com/o/r/tree/main`, `github.com/o/..`, 201 characters.

**Expected:** Step 1 is accepted. Step 2 shows "Use a URL like github.com/owner/repo." and sends no check. A reloaded draft shows `https://github.com/o/r` and rechecks once.

### GH-021 · P1 · Changing the URL
1. Verify repo A, then type repo B's URL while A's check is still delayed (use `pending`).

**Expected:** The result always belongs to the URL on screen. SUBMIT is disabled until the current URL verifies.

### GH-022 · P1 · Repo check API
1. `POST /api/apply/repo-check` unlinked.
2. Linked, with an extra `login` field naming another account.
3. Invalid URL; body over 1 KB.

**Expected:** 200 `github_not_linked`; only the linked account is checked; 422; 413.

## Admin (ADM)

Use throwaway users for anything that changes or deletes accounts.

### ADM-001 · P0 · Non-admins
**User:** member, probationary, pending.
1. Open `/admin`.

**Expected:** HTTP 404 page. No user data in the response.

### ADM-002 · P0 · Non-admin API calls
**User:** member and pending.
1. Call status change, delete, admin grant and points on another user, same origin.

**Expected:** 404 for each. Nothing changes.

### ADM-003 · P1 · Page contents
**User:** admin.
1. Open `/admin`.

**Expected:** "Access Control"; tabs Pending (default), Probationary, Members with correct counts; rows with name, email, member ID; own row marked "YOU" with no status, delete or award buttons; owners marked OWNER and "PROTECTED"; no "Make admin" buttons for a non-owner.

### ADM-004 · P1 · Search
1. Search by name, email and member ID in each tab. Search nonsense.

**Expected:** Case-insensitive matches within the tab; "No <tab> users."

### ADM-005 · P0 · Approve
**Pre:** pending user X.
1. "Approve as member". Repeat for another with "Approve as probationary".
2. X reloads `/profile`; a visitor opens X's public page.

**Expected:** "Updated.", row and counts move and survive reload. X gets full access and appears publicly and in `/members`.

### ADM-006 · P1 · Promote and demote
1. "Make member", then "Make probationary".

**Expected:** Status changes everywhere: profile tile, public badge, directory section.

### ADM-007 · P0 · Remove access
1. Press "Remove access", dismiss the prompt.
2. Press again, accept.

**Expected:** Step 1 changes nothing. Step 2 moves the user to Pending; their profile shows "Standing By", and they vanish from public page, directory, leaderboard and card API.

### ADM-008 · P1 · Failed update
1. Block the request and change a status.

**Expected:** An error shows and the row returns to its previous tab, with its ADMIN badge if it had one.

### ADM-009 · P0 · Status API refusals
**User:** admin.
1. Change own status; an owner's; an unknown UUID; `abc`.
2. Body `{status:"admin"}`, extra keys, `text/plain`.
3. Foreign `Origin`.

**Expected:** Step 1: 400 each ("This status cannot be changed"; `abc` gives "Invalid route parameters"). Step 2: 422, 422, 415. Step 3: 403. Nothing changes.

### ADM-010 · P0 · Pending admin is locked out
**Pre:** user B has status pending and `is_admin` true, set in the database; not an owner.
1. As B, open `/admin`.
2. With same origin and a valid user ID, call `PATCH` and `DELETE /api/admin/members/<id>`, `PATCH .../admin` and `POST .../points`.
3. Open `/`, `/members`, `/leaderboard`, `/apply` and the avatar menu.

**Expected:** 404 for the page and all four calls; nothing changes. No "Admin" link anywhere. (Regression for SB-05, fixed.)

### ADM-011 · P1 · Delete a pending user
1. Press "Delete". Type `nope`, confirm.
2. Type `DELETE`, confirm.

**Expected:** Step 1 refuses with a visible message. (SB-06) Step 2 shows "<name> deleted."; the row is gone after reload; the account, submission and points are removed.

### ADM-012 · P1 · Deleted user's open session
1. The deleted user, still signed in, opens `/profile` and `/apply` and saves via API.

**Expected:** No access and no data recreated. They are sent to sign in. (SB-19)

### ADM-013 · P0 · Delete refusals
1. API delete of a member, a probationary user, an owner, self, an unknown UUID.
2. Foreign `Origin`.

**Expected:** 400 "Only pending users can be deleted" (twice), 403, 403, 404; 403. Nothing deleted. "Delete" shows only on pending rows.

### ADM-014 · P1 · Award points
1. "Award points" on a member. Check the default 10 and presets +5, +10, +25, −5.
2. Enter a reason, confirm.

**Expected:** "Awarded +10 to <name>.", dialog closes, "Recent awards" lists points, name, reason, admin name and date; leaderboard updates on next load.

### ADM-015 · P1 · Award validation
1. Confirm with 0, empty, 101, −101, 1.5, empty reason.

**Expected:** A message visible in the dialog, nothing saved. (SB-06)

### ADM-016 · P1 · Points API
1. Award to a pending user, self, unknown UUID.
2. Send `"10"`, 1.5, 0, 101, a 121-character or blank reason.
3. Foreign `Origin`.

**Expected:** 400, 403, 404; 422 each; 403. No award recorded.

### ADM-017 · P2 · Recent awards limit and dates
**Pre:** 25 awards; browser locale differs from the server's.
1. Open `/admin` and watch the console.

**Expected:** 20 newest first; no console or hydration errors. (SB-25)

### ADM-018 · P2 · Dialog dismissal
1. Open each dialog; close with Cancel, outside click, Escape.

**Expected:** All three close it without acting. (SB-26)

### ADM-019 · P1 · Owner grants and revokes admin
**User:** owner.
1. "Make admin" on a member; that user opens `/admin`.
2. "Revoke admin", dismiss; then accept.

**Expected:** "Admin granted." and access works. Dismiss changes nothing. "Admin revoked." and the user gets 404 at once. No button on self, owners or pending users.

### ADM-020 · P0 · Admin grant refusals
1. A non-owner admin calls `PATCH .../admin`.
2. Owner targets self, another owner, an unknown UUID.
3. Send `isAdmin: "true"`, `isOwner: true`, and a foreign `Origin`.

**Expected:** 404; 400, 400, 404; 422, 422, 403. No one can become owner.

### ADM-021 · P1 · No admin rights for pending users
**User:** owner.
1. API grant admin to a pending user.

**Expected:** Refused. (SB-28)

### ADM-022 · P0 · Removing access clears admin
**Pre:** admin A; throwaway admin B.
1. A presses "Remove access" on B and accepts.
2. Read B's row in the database.
3. B opens `/admin`.
4. A approves B again; B opens `/admin`.

**Expected:** The ADMIN badge disappears at once. `is_admin` is false. B gets 404 before and after approval, until an owner grants admin again. (Regression for SB-05, fixed.)

### ADM-023 · P1 · Only the owner grants or revokes admin
**User:** admin, not an owner.
1. With same origin, call `PATCH .../admin` to grant admin to a member.
2. Call it to revoke another admin.

**Expected:** 404 for both. Neither profile changes.

## Other APIs (API)

These have no UI.

### API-001 · P1 · Health
1. `GET /api/health`.

**Expected:** 200 `{status:"ok"}`. With the database down: 500 with no internal detail.

### API-002 · P1 · Generate card
**User:** member and probationary.
1. `POST /api/membership/generate` twice.

**Expected:** 200, same existing member ID both times.

### API-003 · P1 · Generate card refusals
**User:** pending; member with foreign `Origin`.
1. Call it.

**Expected:** 403 for both.

### API-004 · P1 · List communities
1. `GET /api/communities` logged out and as a member who joined one.

**Expected:** Active communities by name; `is_member` true only for the joined one.

### API-005 · P1 · Join community
1. Member joins an active community twice.
2. Pending user joins; inactive or unknown ID; non-UUID; extra key; foreign `Origin`.

**Expected:** `joined: true` both times, one membership. Then 403, 400, 422, 422, 403.

### API-006 · P0 · Tickets are private
1. Member A creates a ticket. A and B list tickets.

**Expected:** Only A sees it. A pending user may list only their own.

### API-007 · P1 · Ticket validation
1. Pending user creates one.
2. Title of 4 and 201 characters, description of 2001, bad priority, extra key, inactive community, foreign `Origin`.

**Expected:** 403; 422 for each field case; 400 for the community; 403. Default priority is medium.

### API-008 · P2 · Wrong method
1. `DELETE /api/profile`, `POST /api/leaderboard`.

**Expected:** 405. Nothing changes.

## Rate limits (RATE)

For each: send requests quickly until refused. A refusal is 429 `rate_limited`; for per-address limits it carries `Retry-After`. Invalid or unauthenticated requests count too.

### RATE-001 · P1 · Per-address API limits
**User:** as the endpoint needs; a unique `x-real-ip` per row.

| Endpoint | Allowed in a burst |
|---|---|
| `GET /api/health` | 20 |
| `GET /api/leaderboard`, `GET /api/profile`, `GET /api/communities`, `GET /api/tickets` | `RATE_LIMIT_RPM` (default 60) |
| `PATCH /api/profile` | 20 |
| `GET /api/membership/<id>` (all IDs share it) | 120 |
| `POST /api/membership/generate` | 5 |
| `POST /api/communities` | 30 |
| `POST /api/tickets` | 10 |
| each admin endpoint and method | 10 |
| `GET /api/apply/draft` | 120 |
| `PUT /api/apply/draft` (logged out) | 120 |
| `POST /api/apply/repo-check` (logged out) | 60 |
| `POST /api/apply/submit` (logged out) | 30 |

**Expected:** The next request is refused. Limits refill over time, so allow a little tolerance.

### RATE-002 · P1 · Recovery and isolation
1. Exhaust one limit; wait `Retry-After`; retry. Try another address and another endpoint.

**Expected:** Works again after the wait. Others were never blocked.

### RATE-003 · P1 · Auth callback
1. Open `/api/auth/callback` 11 times quickly.

**Expected:** The 11th is 429 "Too many callback attempts" with `Retry-After`.

### RATE-004 · P1 · Account limits for apply
**User:** one account, rotating `x-real-ip`.
1. Draft: 11 saves. Repo check: 6. Submit: 4.

**Expected:** The last of each is 429 despite new addresses, with `Retry-After`. (SB-27)

### RATE-005 · P2 · GitHub budget
**User:** dedicated account.
1. Make 31 repo checks, paced to stay inside the 10-per-minute limit.

**Expected:** Refused once the shared allowance of 30 (refilling 1 a minute) is used; submit is refused too. Slow test.

### RATE-006 · P1 · Limits in the UI
1. As a user, trigger the draft, repo-check and submit limits.
2. Trigger the profile save limit.

**Expected:** Draft shows "NOT SAVED // RETRYING" and recovers. Repo check shows "Waiting: too many checks in a row." and retries. Submit and profile show "Too many requests…". No data lost.

### RATE-007 · P1 · GitHub link limits
1. Open `/api/github/link` 6 times quickly; same for the callback.

**Expected:** `/apply` with "Too many attempts. Try again shortly."

## Not testable

| Area | Why |
|---|---|
| Google OAuth (button press to Google and back) | Needs the real Google consent screen and a real account. E2E signs in with saved password sessions. |
| `/api/auth/callback` profile creation (new profile, member ID, default probationary, onboarding or `next` redirect, safe `next` after success) | Needs a real OAuth code with its matching PKCE verifier. The error paths are covered by AUTH-006 to 008 and RATE-003. |
| GitHub OAuth denial and token failure | The fake GitHub always approves and has no outcome for denial or a failed token exchange. The notices are checked by GH-006. |

Also out of reach with the current harness, because the server runs with one fixed environment: "GitHub linking is not configured yet", "Repository checks are not configured", and the 503 when account removal is not configured. The live "Could not start Google sign-in" path depends on the OAuth start failing.

## Suspected bugs

Found by reading the code. None has been reproduced. Fill in each "Decision".

### SB-01
- **Bug:** `ALUMNI` can be picked but is never saved. A stored year 5 is wiped by any profile or sigil save.
- **Evidence:** `app/profile/ProfileClient.tsx:53,185`; `app/onboarding/OnboardingClient.tsx:102`
- **Cases:** ONB-007, PROF-017, 018
- **Decision:** undecided

### SB-02
- **Bug:** Cohort on the profile and card is always the current year, not the member's cohort. The fix touches the protected member card.
- **Evidence:** `app/profile/ProfileClient.tsx:107-127`; `app/lib/identity.ts:13`
- **Cases:** PROF-005
- **Decision:** won't fix this round, use `test.fixme`

### SB-03
- **Bug:** The pending screen has no sign out or home link, and promises a notification that nothing in the app sends.
- **Evidence:** `app/profile/WaitingScreen.tsx`
- **Cases:** PROF-004
- **Decision:** undecided

### SB-04
- **Bug:** A tall public profile is likely clipped and cannot be scrolled (fixed, centred container).
- **Evidence:** `app/v/[id]/ProfileShell.tsx:39-45`; `app/v/[id]/page.tsx:97`
- **Cases:** PUB-008
- **Status:** unverified: confirm by running before treating as a bug
- **Decision:** undecided

### SB-05 · FIXED
- **Bug:** An admin moved to pending kept full admin access. Now pending admins get 404, and removing access clears `is_admin`. Owners are exempt.
- **Evidence:** `lib/guards.ts:10-34`; `app/admin/page.tsx:47`; `app/api/admin/members/[id]/route.ts:38-39`; `test/admin-pending.test.ts`
- **Cases:** ADM-010, 022
- **Decision:** fixed

### SB-06
- **Bug:** Award and delete errors are shown on the page behind the dimmed dialog.
- **Evidence:** `app/admin/AdminClient.tsx:343-354,584-597`
- **Cases:** ADM-011, 015
- **Decision:** undecided

### SB-07
- **Bug:** Length and link errors show technical wording that does not name the field; inputs have no length limit.
- **Evidence:** `lib/validations/profile.ts:8,13,20-26`; `app/profile/EditDrawer.tsx:171-188`
- **Cases:** ONB-005, 006, PROF-015, 020
- **Decision:** undecided

### SB-08
- **Bug:** A blank onboarding name (spaces) is dropped silently and the user moves on.
- **Evidence:** `app/onboarding/OnboardingClient.tsx:100`
- **Cases:** ONB-005
- **Decision:** undecided

### SB-09
- **Bug:** Cancelling Google sign-in probably shows "link was incomplete": the provider's error is ignored when there is no code.
- **Evidence:** `app/api/auth/callback/route.ts:51-56`
- **Cases:** AUTH-008
- **Status:** unverified: confirm by running before treating as a bug
- **Decision:** undecided

### SB-10
- **Bug:** Changing a directory filter keeps the old page number.
- **Evidence:** `app/members/page.tsx:137-154,373`
- **Cases:** MEM-007
- **Decision:** undecided

### SB-11
- **Bug:** A failed sigil save leaves the new sigil on screen. A profile with no name cannot save a sigil at all.
- **Evidence:** `app/profile/ProfileClient.tsx:170-175,509-514`
- **Cases:** PROF-063
- **Decision:** undecided

### SB-12
- **Bug:** Missing public profiles probably answer HTTP 200 because the loading screen streams first.
- **Evidence:** `app/v/[id]/loading.tsx`; `app/v/[id]/page.tsx:79`
- **Cases:** PUB-004
- **Status:** unverified: confirm by running before treating as a bug
- **Decision:** undecided

### SB-13
- **Bug:** Apply shows "DRAFT SAVED" while an over-length answer or invalid URL is not saved.
- **Evidence:** `app/apply/view.ts:37-45`; `app/apply/ApplyForm.tsx:55-62`
- **Cases:** APPLY-006
- **Decision:** undecided

### SB-14
- **Bug:** A user's default sigil differs on the leaderboard from the directory and card.
- **Evidence:** `app/leaderboard/page.tsx:287`; `app/members/page.tsx:468-472`
- **Cases:** MEM-010
- **Decision:** undecided

### SB-15
- **Bug:** `/admin` loses the return path at login; signed-in users still get the login page.
- **Evidence:** `app/admin/page.tsx:38`; `app/login/page.tsx`
- **Cases:** AUTH-003, 009
- **Decision:** undecided

### SB-16
- **Bug:** Grain on `/profile` keeps moving with reduced motion.
- **Evidence:** `app/profile/ProfileClient.tsx:519-524`
- **Cases:** GEN-008
- **Decision:** undecided

### SB-17
- **Bug:** Clearing a saved choice in onboarding does not clear it.
- **Evidence:** `app/onboarding/OnboardingClient.tsx:101-103`
- **Cases:** ONB-008
- **Decision:** undecided

### SB-18
- **Bug:** Copy buttons say "COPIED" even when copying fails.
- **Evidence:** `app/profile/ProfileClient.tsx:349`; `app/v/[id]/CopyLink.tsx:14`
- **Cases:** PROF-006, PUB-010
- **Decision:** undecided

### SB-19
- **Bug:** A session with no profile gets a bare 404 on `/profile`, with no way to recover.
- **Evidence:** `app/profile/page.tsx:25-27`
- **Cases:** PROF-008, ADM-012
- **Decision:** undecided

### SB-20
- **Bug:** Lowercase member IDs pass the format check but find nothing.
- **Evidence:** `app/v/[id]/page.tsx:14,21-25`
- **Cases:** PUB-006
- **Decision:** undecided

### SB-21
- **Bug:** Members and Probationary share one page number.
- **Evidence:** `app/members/page.tsx:127-132,540-565`
- **Cases:** MEM-006
- **Decision:** undecided

### SB-22
- **Bug:** Zero totals are removed after taking 50, so fewer than 50 may show.
- **Evidence:** `lib/points-queries.ts:72-90`
- **Cases:** LB-007
- **Decision:** undecided

### SB-23
- **Bug:** Footer says "OPEN UNTIL DEADLINE" when closed, and the deadline is never shown.
- **Evidence:** `app/apply/ApplyForm.tsx:429-431`
- **Cases:** APPLY-016
- **Decision:** undecided

### SB-24
- **Bug:** An empty repository is reported as "you have no commits".
- **Evidence:** `lib/github/repo-check.ts:140,168`
- **Cases:** GH-015
- **Decision:** undecided

### SB-25
- **Bug:** Award dates are formatted differently on server and browser, risking a hydration error.
- **Evidence:** `app/admin/AdminClient.tsx:575`
- **Cases:** ADM-017
- **Decision:** undecided

### SB-26
- **Bug:** Admin dialogs ignore Escape.
- **Evidence:** `app/admin/AdminClient.tsx:584-851`
- **Cases:** ADM-018
- **Decision:** undecided

### SB-27
- **Bug:** Apply's account limits give no `Retry-After`.
- **Evidence:** `lib/apply/submissions.ts:13-17`
- **Cases:** RATE-004
- **Decision:** undecided

### SB-28
- **Bug:** An owner can still grant admin to a pending user through the API. The flag has no effect while pending and takes effect on approval. Split from SB-05.
- **Evidence:** `app/api/admin/members/[id]/admin/route.ts:26-43`
- **Cases:** ADM-021
- **Decision:** fix later, low priority

### SB-29
- **Bug:** An invalid or half-typed live URL makes the server refuse the whole draft save, so other fields are not saved either.
- **Evidence:** `app/apply/view.ts:45`; `lib/validations/apply.ts:24`
- **Cases:** APPLY-024
- **Decision:** fix next

### SB-30
- **Bug:** A save sent while the page reloads can land after the new page has read the draft. The page then shows older text, and the next edit overwrites the newer saved text without warning.
- **Evidence:** `app/apply/useAutosave.ts:96-106`; `lib/apply/submissions.ts:60-72`
- **Cases:** APPLY-025, APPLY-004
- **Decision:** fix now

### SB-31
- **Bug:** A stale page overwrites newer draft text on submit. Submit has no version check.
- **Evidence:** `app/api/apply/submit/route.ts`; `lib/apply/submissions.ts` (`saveDraft` is called there without a version)
- **Cases:** none yet
- **Decision:** deferred

### SB-32
- **Bug:** After "SAVE SIGIL →" the focus does not return to "Change sigil". The editor closes and the save starts in the same render, so the button is disabled when the focus is sent, and the focus is lost.
- **Evidence:** `app/profile/ProfileClient.tsx` (`onSave` of `SigilEditor` calls `saveProfile`, which sets the saving state); `app/profile/EditDrawer.tsx` (`disabled={saving}` on the button; the focus effect on `covered`)
- **Cases:** PROF-060
- **Decision:** fixed (ea3a1db)

### Open questions

1. Should a user whose access was removed still edit their profile (PROF-085, ONB-010)?
2. Should pending users be allowed to apply (APPLY-002)? The sign-in flow suggests this is intended.
3. `/privacy` and `/terms` are noted in `AGENTS.md` as required for Google verification, but no such pages exist.

## Coverage

"NT" marks behaviour listed under Not testable.

### Pages

| Route | P0 | Cases | Gaps |
|---|---|---|---|
| `/` | none | GEN-001, 002, 003, 008, 009 | Visual animation quality |
| `/login` | none | AUTH-004, 005, 009, GEN-009 | Google round trip (NT) |
| `/onboarding` | AUTH-001, ONB-001 | ONB-001 to 010, AUTH-001 | Google name prefill (NT) |
| `/profile` | AUTH-001, 010, PROF-001, 003, 010, 045 | PROF-001 to 008, 010 to 022, 030, 031, 040 to 043, 045, 050 to 054, 060 to 063, 070, 071, AUTH-001, 010 to 012, ADM-012 | Mobile layout only partly (PROF-007) |
| `/v/[id]` | PUB-001, 003, 012, PROF-045 | PUB-001 to 012, PROF-045 | Loading skeleton |
| `/v/[id]/opengraph-image` | none | PUB-013 | Pixel check |
| `/members` | MEM-001, PUB-012 | MEM-001 to 010, PUB-012, GEN-004, 007 | |
| `/leaderboard` | LB-005, PUB-012 | LB-001 to 007, MEM-010, PUB-012 | |
| `/apply` | AUTH-002, APPLY-003, 009, 019, GH-001 | APPLY-001 to 019, 024, GH-001 to 003, 006, 010 to 021, AUTH-002, RATE-006 | |
| `/admin` | ADM-001, 005, 007, 010, 022 | ADM-001, 003 to 008, 010, 011, 014, 015, 017 to 019, 022, AUTH-003 | |
| Not found / error | PUB-003 | GEN-006, 007, PUB-003 to 005 | |

### API endpoints

| Endpoint | P0 | Cases | Rate limit |
|---|---|---|---|
| `GET /api/auth/callback` | AUTH-007 | AUTH-006 to 008, success path NT | RATE-003 |
| `GET /api/profile` | AUTH-013 | PROF-080, AUTH-013 | RATE-001 |
| `PATCH /api/profile` | AUTH-013, PROF-032, 044, 081, 082 | PROF-032, 044, 081 to 085, AUTH-013 | RATE-001, 006 |
| `GET /api/membership/[id]` | PUB-014 | PUB-014 | RATE-001 |
| `POST /api/membership/generate` | AUTH-013 | API-002, 003, AUTH-013 | RATE-001 |
| `GET /api/leaderboard` | LB-005 | LB-005, 008 to 010 | RATE-001 |
| `GET /api/apply/draft` | AUTH-013, APPLY-020 | APPLY-020, AUTH-013 | RATE-001 |
| `PUT /api/apply/draft` | AUTH-013, APPLY-020 | APPLY-020, 021, 023, 024, AUTH-013 | RATE-001, 004, 006 |
| `POST /api/apply/repo-check` | AUTH-013 | GH-022, APPLY-023, AUTH-013 | RATE-001, 004 to 006 |
| `POST /api/apply/submit` | AUTH-013, APPLY-019, 022 | APPLY-018, 019, 022, 023, AUTH-013 | RATE-001, 004 to 006 |
| `GET /api/github/link` | GH-001 | GH-001, 002, 005 | RATE-007 |
| `GET /api/github/callback` | GH-001, 004 | GH-001, 004, 005; denial and token failure NT | RATE-007 |
| `PATCH /api/admin/members/[id]` | AUTH-013, ADM-002, 005, 007, 009, 010, 022 | ADM-002, 005 to 010, 022, AUTH-013 | RATE-001 |
| `DELETE /api/admin/members/[id]` | AUTH-013, ADM-002, 010, 013 | ADM-002, 010 to 013, AUTH-013 | RATE-001 |
| `PATCH /api/admin/members/[id]/admin` | AUTH-013, ADM-002, 010, 020 | ADM-002, 010, 019 to 021, AUTH-013 | RATE-001 |
| `POST /api/admin/members/[id]/points` | AUTH-013, ADM-002, 010 | ADM-002, 010, 014, 016, AUTH-013 | RATE-001 |
| `GET /api/communities` | none | API-004 | RATE-001 |
| `POST /api/communities` | AUTH-013 | API-005, AUTH-013 | RATE-001 |
| `GET /api/tickets` | AUTH-013, API-006 | API-006, AUTH-013 | RATE-001 |
| `POST /api/tickets` | AUTH-013, API-006 | API-006, 007, AUTH-013 | RATE-001 |
| `GET /api/health` | none | API-001 | RATE-001 |
