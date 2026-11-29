<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# TECH30 — agent notes

TECH30 is a new KIIT tech society. This repo turns its teaser site into a member portal: Google sign-in, a shareable LinkedIn-lite profile link, and the existing membership card. Explain things in plain words, give exact commands, and make every flow foolproof.

## Stack

- Next.js 16.4.6 (App Router, Turbopack), React 19, TypeScript strict, Node >= 20, npm.
- **One app on one port (3000).** Code lives in `app/`; Prisma schema in `prisma/`.
- Database: Supabase Postgres through Prisma only. The Supabase Data API is DISABLED, so the browser never queries tables.
- Auth: Supabase Auth, **Google OAuth only**, PKCE via `@supabase/ssr` (>= 0.12; 0.3.x silently breaks the callback with `AuthPKCECodeVerifierMissingError`).
- Fonts: Anton + Space Mono (`next/font/google`). Design tokens and `t30-*` classes live in `app/globals.css`.

## Conventions

- All input validated with zod. API routes use `defineRoute` (`lib/http.ts`): auth, rate limit, params schema, `{ data, error }` envelope.
- API JSON is snake_case, code is camelCase, DB columns are snake_case via `@map`.
- Schema changes go through `prisma migrate` (generated). **Never hand-write SQL migrations.** The one exception is RLS/grants SQL, kept in `supabase/`; one-off data fixes may live in `prisma/manual/` and must be run by hand.
- Docs first: for any non-trivial change write a short plan before code. Commits: conventional-commits, imperative, <= 72 chars. Branches: `phase-<number>-<short-name>` (e.g. `phase-8b-member-list`). One commit per phase minimum.
- Copy and UI text stay short and direct. Fewer options beats more options.
- Respect `prefers-reduced-motion` (see `PRODUCT.md`): every animation needs a static fallback.

## Build / test / lint commands

- Install: `npm install`
- Dev: `npm run dev` (target: single app, <http://localhost:3000>)
- Typecheck: `npm run typecheck` · Lint: `npm run lint` · Build: `npm run build`
- DB (run in the app that owns `prisma/`): `npm run db:migrate -- --name <name>`, `npm run db:migrate:deploy`, `npm run db:seed`, `npm run db:studio`
- Audit: `npm audit --omit=dev` (goal: zero high/critical)
- A change is done only when typecheck, lint, and build all pass.

## Architecture

- **App** (`app/`): `page.tsx` (home), `components/` (Navbar with ACCESS LOCKED tabs, Cursor, Headline, etc.), `profile/` (ProfileClient = **the membership card**, SigilEditor), `lib/` (`constants.ts` with `BRAND_DOMAIN`/`/v/` handle prefix, `sigils.ts`, `canvas.ts` card renderer, `http.ts`, `prisma.ts`, `guards.ts`), `api/` routes.
- `lib/supabase/{server,client,middleware}.ts` handle session refresh and protected prefixes (`/profile`, `/onboarding`).
- `prisma/schema.prisma` (Profile, Community, Ticket, Roadmap, LeaderboardScore, ActivityLog, Application models; migration `20260529000000_init`).
- Public profile URL is `/v/<memberId>` (e.g. `T30-XXXX-NNNN`). The handle is computed as `<domain>/v/<memberId>` and is never stored.

## In-scope / out-of-scope

- In scope: `app/`, `prisma/`, `supabase/`, `test/`, root `package.json`, README, AGENTS.md.
- Out of scope: `node_modules/`, `.next/`, `.git/`, any `.env*`, `.opencode/memory/`, `_archive/` (old backend UI; can be deleted once no longer needed).
- Do not delete backend features (communities, tickets, roadmap, leaderboard, applications). Keep their APIs working but do not expose them in the UI; the nav tabs stay ACCESS LOCKED. Ask before removing anything.

## Security notes

- Secrets live in `.env.local` only. Never read, print, log, or commit them. If a real `.env.local` was ever shared, rotate the DB password.
- The Supabase anon/publishable key is public by design. The DB password and any service-role/secret key are not.
- `isAdmin`/`isOwner` are set only by hand via `supabase/make_admin.sql` / `supabase/make_owner.sql`. No page or API may promote an owner. Admin checks run server-side against the DB on every request.
- Pending users never appear on public routes (`/v/<memberId>`, `/api/membership/<id>`, `/api/leaderboard`, `/members`).
- Keep: `safeNext` open-redirect guard, per-route rate limits, and nonce-based CSP generated in `proxy.ts`. Email/password signup stays disabled in Supabase.
- `.gitignore` exists; `.env.local` is not committed. Still check `git log --all -- .env.local` for leaked secrets.
- Per-IP rate limits assume the app runs behind a trusted proxy/edge that overwrites `x-real-ip` (Vercel does). Verify this holds in production, or direct-to-Node deployments can spoof their IP and bypass limits.

## Models to prefer for this project

- Use the agent, not a hard-coded model: `plan` first to scope each phase, then `build` to implement, `sec` to review auth/RLS/admin, `@cheap` for trivial reads, `/escalate` only when stuck twice.
- Go has one shared allowance and GLM-5.3 has a much smaller monthly limit than the old GLM-5.2. Keep GLM-5.3 for `sec` and `/escalate`; run long implementation phases on a high-allowance model. Check `opencode stats` between phases.
- One branch per phase (`phase-<number>-<short-name>`), branched from up-to-date `main`; commit after every phase. Follow the global rules (diff-first, ask before any rewrite over ~200 lines).

## Notes

- **Do not touch the membership card**: `ProfileClient` card markup, `canvas.ts` `drawCard`, `sigils.ts`, `SigilEditor`, and their CSS stay visually and behaviourally identical.
- Decisions already made by the team: Google sign-in only; keep Prisma (do not migrate to Drizzle); new sign-ups start as `probationary`; admins can promote to `member` or remove access to `pending`; both approved statuses get public profiles, listed separately where relevant; `/admin` exists; resume import is dropped.
- Brand tone (from `PRODUCT.md`): deliberate, underground, communal, dry and precise. No generic SaaS look.
- Google's consent screen shows the Supabase project URL until the app is brand-verified or a Supabase custom domain is set; `/privacy` and `/terms` pages are required for verification.

## Decisions by team

- Public profile URL is /v/<memberId> (T30-XXXX-NNNN). There is no slug:
  wherever MASTER_PROMPT.md says "slug", use memberId. The handle is computed
  as <domain>/v/<memberId>, never stored.
