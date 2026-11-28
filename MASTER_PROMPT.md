# MASTER PROMPT: TECH30 full merge overhaul

Read `AGENTS.md` and `tech30-teaser/PRODUCT.md` first. Then work through the phases below **in order**. After each phase: run typecheck, lint and build, commit, and give me a 5-line summary plus the exact commands I should run to see it working. I am new to web dev: explain errors in plain words and never assume I know a command.

## Mission
TECH30 is a new KIIT tech society. Turn the teaser site into a member portal where members sign in with Google, get a LinkedIn-lite profile with a shareable link, and keep the existing membership card. Everything must run as **one Next.js app on one port (3000)**, on the latest patched packages, with the teaser's UI as the design base.

## How to run this
- For each phase: start in the `plan` agent (read-only) to map files and risks, then switch to `build` to implement. Use `@frontend` for UI/CSS work, `sec` to review Phases 3, 4 and 7, `@cheap` for trivial reads, and `/escalate` only if stuck twice. Follow the global AGENTS.md rules (diff-first, ask before any rewrite over ~200 lines).
- Check `opencode stats` between phases. If the usage allowance runs low, tell me and stop at a clean commit instead of rushing.

## What the team asked for (from their chat)
- Google sign-in only, no email sign-in. Use Supabase. Use an ORM so nobody writes SQL by hand and "accidentally deletes data". Chitraksh said Prisma or Drizzle, either is fine: **keep Prisma, do not migrate**.
- Get the name (and photo) from the Google account. Only ask for the name if Google doesn't give one. Do not ask anything else that can be inferred.
- Keep it "sweet simple and direct". The flow must be **foolproof**: KIIT users get confused by options, so show the minimum, one obvious next step per screen, no extra settings.
- Members share their TECH30 profile link like a LinkedIn profile ("tell someone about myself and what I do by sending one link"). Lightweight.
- Everyone in TECH30 is featured. Probationary members get their own separate list. Add an approval system.
- Design: the teaser UI is the base ("already very premium"). Keep it, make new screens minimal in the same language. Creative freedom on new screens only.
- The **card feature is unique: do not touch it** (see constraints).
- The three goals: (1) the shareable link works flawlessly, (2) updating a profile is trivially easy, (3) if possible, resume upload auto-fills the profile.
- `/admin` is built last, after OAuth and profiles.

## Hard constraints
1. **Do not change the membership card**: `ProfileClient` card markup, `lib/canvas.ts` `drawCard`, `lib/sigils.ts`, `SigilEditor`, and their CSS. Visuals and behaviour stay identical. Only change where the data comes from.
2. No email/password login anywhere. No new user-facing options "just in case".
3. No hand-written SQL migrations. Use `prisma migrate`. The only hand-written SQL allowed is RLS/grants in `supabase/`.
4. Never read, print, or commit secrets. Do not run destructive DB commands (`migrate reset`, `db push --force-reset`, DROP) without asking me first.
5. Do not delete backend features (communities, tickets, roadmap, leaderboard, applications). Keep the APIs, hide them from the UI, keep nav tabs ACCESS LOCKED. Ask before removing anything.
6. Respect `prefers-reduced-motion` and keep WCAG AA.

## Phase 0: Recon and repo hygiene
- Create branch `merge/single-app`. Show `git status` and the repo layout.
- There is no root `.gitignore` and `node_modules/` was committed. Add a proper `.gitignore` (node_modules, .next, .env*, !*.example, *.tsbuildinfo, .opencode/memory if private). `git rm -r --cached` node_modules, .next and any `.env*`.
- Run `git log --all --oneline -- .env.local` and `git grep -n -i "password\|secret\|service_role"`. If secrets were ever committed, tell me plainly and list what I must rotate.
- Write a short plan (what moves where) before touching code. Wait for my "go" only if you hit a decision listed under "Ask me first".

## Phase 1: Packages and vulnerabilities
- Upgrade **everything** to current stable versions that build, in both apps: Next to the latest patched 16.x (>= 16.4.6), React/React DOM aligned across the repo, `@supabase/ssr` to `^0.12.7` or newer, `@supabase/supabase-js`, `zod`, `postcss`, eslint stack, Prisma 5.x -> latest 6/7 only if migrations still work, `@types/*`.
- `npm audit --omit=dev` must end with **zero high/critical**. For anything you can't fix, explain why and what the risk is. Don't use `npm audit fix --force` blindly: read what it changes.
- Remove unused dependencies. Keep lockfiles committed.

## Phase 2: One app, one port
- Merge into a single Next.js app. Base it on the teaser (Tailwind 4, React Compiler, design). Move in the backend's `lib/`, `prisma/`, `proxy.ts`, `app/api/*`, env loader and auth code. Use `git mv` to keep history. Resulting layout: one `package.json`, one `npm run dev` on **http://localhost:3000**, one `.env.local` and one `.env.local.example`.
- Port backend UI components you still need to Tailwind 4 and restyle them in the teaser's design language (dark, Space Mono, Anton, corner brackets, scramble text, `t30-*` classes). The backend's generic SaaS look is not wanted.
- Next 16 changes to handle: async `cookies()`/`params`, `proxy.ts` instead of `middleware.ts`, Turbopack root config. Read `node_modules/next/dist/docs/`.
- Update the root README and the `dev`, `build`, `start`, `lint`, `typecheck` scripts. Remove `concurrently` and the port-4000 setup. Set `NEXT_PUBLIC_APP_URL=http://localhost:3000`.

## Phase 3: Google-only auth (and fix the login bug)
- **Known root cause of `/login?error=auth_callback`**: `@supabase/ssr@0.3.0` doesn't support the `getAll/setAll` cookie API the code uses, so the PKCE code-verifier cookie is never read. I reproduced this: 0.3.0 throws `AuthPKCECodeVerifierMissingError`, 0.12.7 reads it. The Phase 1 upgrade fixes it. Follow the current `@supabase/ssr` Next.js docs (the newer `setAll` also receives cache headers to forward in the proxy).
- Make the callback log the real exchange error server-side and map error codes to a friendly message on the login screen.
- In dev, build `redirectTo` from `window.location.origin` so `localhost` vs `127.0.0.1` can't break the cookie.
- The Supabase key may be a `sb_publishable_` key. Confirm it works with the upgraded libraries.
- **Replace the teaser's email field with Google sign-in**: the email input in `GateForm`, the 5-step `EnrollModal`, and the `LoginModal` become one "Continue with Google" action in the same visual style (keep the TRANSMIT/TRANSIT scramble feel). Delete the localStorage auth (`lib/auth.ts` member store). The navbar profile dropdown, logout and "View Credential" now use the real session.
- First login: pull name and photo from Google. Then at most one short onboarding screen with the three card fields as tappable chips (branch, year, role, same options the teaser's `EnrollModal` has), all skippable. Ask for the name only if Google gave none.
- Keep `safeNext` open-redirect protection, CSP, and rate limits.

## Phase 4: Data model and status
- Extend `Profile` for the card and profiles: `slug` (unique, `/v/<slug>`), `memberId` (server-issued unique, keep the `T30-XXXX-NNNN` format), `handle`, `cohort`, `branch`, `year`, `role`, `headline`, `bio`, `links` (few, validated URLs), `customSigil` (25 booleans), `avatarUrl`.
- `status` enum: `pending` (default), `probationary`, `member`. `isAdmin` boolean (default false), `statusChangedAt`, `statusChangedBy`. Index on `status`.
- Generate the migration with `prisma migrate`. Keep a `supabase/enable_rls.sql` (RLS on for every public table, including `_prisma_migrations`) as defence in depth even though the Data API is disabled, and `supabase/make_admin.sql` for bootstrapping the first admin by hand.
- Slug rules: derived from the Google name, lowercase, unique, collision-safe, never changes once shared (editing the name must not break existing links).

## Phase 5: Profile editing (goal 2)
- One page. Inline fields, autosave with a clear "Saved" state, at most 5-6 visible fields (name, headline, bio, branch/year/role chips, up to 3 links). No tabs, no settings maze.
- The card on that page updates live from the same data. Persist the sigil editor result to `customSigil`.
- Zod-validate server-side, sanitise text, enforce length limits. Users can edit only their own row and can never change `status`, `isAdmin`, `slug`, or `memberId`.

## Phase 6: Shareable public profile (goal 1)
- Public page `/v/[slug]`: server-rendered, fast, LinkedIn-lite: avatar, name, headline, bio, branch/year/role, links, a Probationary badge where relevant, and the TECH30 card styling. Respect the design language.
- Only `probationary` and `member` profiles are public. Anything else is a real 404.
- Proper link previews: `generateMetadata` with title/description and an OG image (use `next/og`, in the TECH30 style). Test the metadata output.
- A "Copy link" button that copies the **full URL**. The card's existing "Copy Handle" keeps working and can copy the full URL too without any visual change.
- Directory page for the society: Members list, and a separate Probationary list, in the same style. Pending users never appear.
- Fix `/api/membership/[id]` and `/api/leaderboard` so pending users are never exposed.

## Phase 7: Approval gate and `/admin` (build this last)
- Pending users see one screen: signed in, waiting for approval, nothing else to do.
- `/admin` is in the same design language and has three tabs (Pending / Probationary / Members) with counts and a search box. Buttons per row, at most two: Pending -> "Approve as member" or "Approve as probationary"; Probationary -> "Make member" or "Remove access"; Member -> "Make probationary" or "Remove access". "Remove access" asks for confirmation. Optimistic updates with rollback and a clear success/error message.
- Server-side admin check against the DB on every request (never trust the client). Non-admins get a plain 404 on `/admin`. API `PATCH /api/admin/members/:id` can change **only** `status`. No page or API can set `is_admin`.
- Add rate limiting and tests for the guards.

## Phase 8 (stretch): Resume import (goal 3)
- Upload a PDF, parse it server-side, prefill the profile form, and **require the user to confirm** before saving. Never auto-publish. Don't store the file. Cap file size and type, parse in a safe way, and tell the user before upload what happens to their data.
- Start with deterministic extraction (name, email, headline-like lines, links, skills). Use an LLM only if I provide a key, and say so. Skip this phase if anything above isn't finished.

## Phase 9: Branding and Google consent screen
- Add `/privacy` and `/terms` pages in the TECH30 style. Google brand verification requires them, plus a real home page URL.
- Explain what I must do in Google Cloud (app name "Tech30", logo, authorized domain, submit for verification) and the alternatives: a paid Supabase custom domain, or switching to Google Identity Services with `signInWithIdToken` so the consent shows my own site instead of `supabase.co`. Recommend one and don't implement the alternative unless I say so.
- Update metadata, favicon and OG tags from the teaser's cryptic copy to something that works for the real product, keeping the tone from `PRODUCT.md`.

## Phase 10: Verify everything
- `npm run typecheck`, `npm run lint`, `npm run build` all green. `npm audit --omit=dev` shows zero high/critical.
- Tests for: `safeNext`, `requireAdmin`, status filtering on public routes, profile PATCH not allowing `status`/`isAdmin`/`slug`, slug generation collisions.
- Start the app on port 3000 and check by actual requests: `/`, `/login`, `/v/<unknown>` (404), `/admin` as anonymous (redirect to login), API routes return the envelope. Check the built client bundle contains no server secrets.
- Give me a manual click-through checklist for the Google flow with two accounts: new user -> waiting screen; admin approves -> profile live -> share link opens in a private window with a proper preview.
- Finish with: what changed, what is still risky, what I must do manually (Supabase redirect URL `http://localhost:3000/api/auth/callback`, Google Cloud redirect URI, disable the Email provider, run `enable_rls.sql`, `make_admin.sql`, rotate the DB password), and a short list of GitHub issues for anything unfinished that Chitraksh or Atique could pick up.

## Ask me first (stop and ask only for these)
- Deleting any backend feature or file that isn't dead code.
- Switching ORM, framework, or hosting.
- Anything that needs real credentials, a paid service, or a domain decision.
- Any destructive database command.

## Working style
- Small commits, one per phase at least. Don't rewrite files wholesale to make small changes.
- If something fails, show the exact error, explain it, fix it, and re-verify. Never claim something works without running it.
- No scope creep: do not add features that aren't listed here.
