<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# TECH30 — agent notes

TECH30 is a new KIIT tech society. This repo turns its teaser site into a member portal: Google sign-in, a shareable LinkedIn-lite profile link, and the existing membership card. Explain things in plain words, give exact commands, and make every flow foolproof.

## Stack

- Next.js 16.4.6 (App Router, Turbopack, `proxy.ts` not `middleware.ts`), React 19, TypeScript strict, Node >= 20, npm.
- **Today: two apps** in one repo. `tech30-teaser/` (public site: Tailwind 4, GSAP, React Compiler, fake localStorage login) and `backend_api/` (Prisma 5, Supabase Auth, Tailwind 3, zod, zustand). **Target: ONE app on ONE port (3000).**
- Database: Supabase Postgres through Prisma only. The Supabase Data API is DISABLED, so the browser never queries tables.
- Auth: Supabase Auth, **Google OAuth only**, PKCE via `@supabase/ssr` (must be >= 0.12; 0.3.x silently breaks the callback with `AuthPKCECodeVerifierMissingError`).
- Fonts: Anton + Space Mono (`next/font/google`). Design tokens and `t30-*` classes live in the teaser's `app/globals.css`.

## Conventions

- All input validated with zod. API routes use `defineRoute` (`backend_api/lib/http.ts`): auth, rate limit, params schema, `{ data, error }` envelope.
- API JSON is snake_case, code is camelCase, DB columns are snake_case via `@map`.
- Schema changes go through `prisma migrate` (generated). **Never hand-write SQL migrations.** The one exception is RLS/grants SQL, kept in `supabase/`.
- Docs first: for any non-trivial change write a short plan before code. Commits: conventional-commits, imperative, <= 72 chars. Branches: `feature/<name>`. One commit per phase minimum.
- Copy and UI text stay short and direct. Fewer options beats more options.
- Respect `prefers-reduced-motion` (see `PRODUCT.md`): every animation needs a static fallback.

## Build / test / lint commands

- Install: `npm run install:all` (root, until the merge removes the workspace scripts)
- Dev: `npm run dev` (target: single app, <http://localhost:3000>)
- Typecheck: `npm run typecheck` · Lint: `npm run lint` · Build: `npm run build`
- DB (run in the app that owns `prisma/`): `npm run db:migrate -- --name <name>`, `npm run db:migrate:deploy`, `npm run db:seed`, `npm run db:studio`
- Audit: `npm audit --omit=dev` (goal: zero high/critical)
- A change is done only when typecheck, lint, and build all pass.

## Architecture

- **Teaser** (`tech30-teaser/app`): `page.tsx` (boot reveal, glitch headline, email gate), `components/` (GateForm, EnrollModal 5-step, LoginModal, Navbar with ACCESS LOCKED tabs, Cursor), `hooks/` (GSAP/canvas effects), `profile/` (ProfileClient = **the membership card**, SigilEditor), `lib/` (`auth.ts` localStorage, `identity.ts` memberId/handle, `sigils.ts`, `canvas.ts` card renderer, `constants.ts` with `BRAND_DOMAIN`/`/v/` handle prefix).
- **Backend** (`backend_api`): `proxy.ts` + `lib/supabase/{server,client,middleware}.ts` (session refresh, protected prefixes), `lib/{env,http,prisma,rate-limit,logger}.ts`, `prisma/schema.prisma` (Profile, Community, Ticket, Roadmap, Leaderboard, Application models; migration `20260529000000_init`), API routes (`auth/callback`, `profile`, `membership/[id]`, `membership/generate`, `communities`, `leaderboard`, `tickets`, `health`), pages (`login`, `dashboard`, `membership`, `profile`, `help`).
- Public profile URL is `/v/<slug>` because the card's handle already reads `tech30.in/v/<name>-<n>`.

## In-scope / out-of-scope

- In scope: `tech30-teaser/`, `backend_api/`, `prisma/`, `supabase/`, root `package.json`, README.
- Out of scope: `node_modules/`, `.next/`, `.git/`, any `.env*`, `.opencode/memory/`, `tech30-teaser/Socializz-updated.zip` (design archive; read-only reference).
- Do not delete backend features (communities, tickets, roadmap, leaderboard, applications). Keep their APIs working but do not expose them in the UI; the teaser nav tabs stay ACCESS LOCKED. Ask before removing anything.

## Security notes

- Secrets live in `.env.local` only. Never read, print, log, or commit them. A real `.env.local` was found in a shared zip: treat the DB password as exposed and tell the owner to rotate it.
- The Supabase anon/publishable key is public by design. The DB password and any service-role/secret key are not.
- `is_admin` is set only by hand in the Supabase SQL editor. No page or API may set it. Admin checks run server-side against the DB on every request.
- Pending (unapproved) users never appear on public routes (`/v/[slug]`, `/api/membership/[id]`, `/api/leaderboard`).
- Keep: `safeNext` open-redirect guard, CSP in `next.config`, per-route rate limits. Email/password signup stays disabled in Supabase.
- No `.gitignore` at repo root today and `node_modules/` was committed: fix first, and check `git log --all -- .env.local` for leaked secrets.

## Models to prefer for this project

- Use the agent, not a hard-coded model: `plan` first to scope each phase, then `build` to implement, `@frontend` for UI/CSS, `sec` to review auth/RLS/admin, `@cheap` for trivial reads, `/escalate` only when stuck twice.
- Go has one shared allowance and GLM-5.3 has a much smaller monthly limit than the old GLM-5.2. Keep GLM-5.3 for `sec` and `/escalate`; run long implementation phases on a high-allowance model. Check `opencode stats` between phases.
- Work on branch `merge/single-app`, commit after every phase, and follow the global rules (diff-first, ask before any rewrite over ~200 lines).

## Notes

- **Do not touch the membership card**: `ProfileClient` card markup, `canvas.ts` `drawCard`, `sigils.ts`, `SigilEditor`, and their CSS stay visually and behaviourally identical. Only the data source changes (localStorage -> database).
- Decisions already made by the team: Google sign-in only; keep Prisma (do not migrate to Drizzle); users start `pending` and an admin approves them as `probationary` or `member`; both get profiles, with probationary listed separately; `/admin` is built LAST; resume auto-fill is optional and comes after everything else.
- Brand tone (from `PRODUCT.md`): deliberate, underground, communal, dry and precise. No generic SaaS look.
- Google's consent screen shows the Supabase project URL until the app is brand-verified or a Supabase custom domain is set; `/privacy` and `/terms` pages are required for verification.

## Decisions by team

- Public profile URL is /v/<memberId> (T30-XXXX-NNNN). There is no slug:
  wherever MASTER_PROMPT.md says "slug", use memberId. The handle is computed
  as <domain>/v/<memberId>, never stored.
