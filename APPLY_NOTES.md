# /apply notes (read first; AGENTS.md rules still apply)
1. Stack: Next.js 16.4.6 App Router, React 19, TS strict, npm. Read `node_modules/next/dist/docs/` before coding. `lib/` and `app/` are separate roots.
2. Auth: Supabase Auth, Google only (`@supabase/ssr`). Pages: `getSessionUser()` (`lib/supabase/server.ts`). APIs: `defineRoute` (`lib/http.ts`: auth, zod, rate limit, `{data,error}`, snake_case).
3. Account: `auth.users.id` (uuid). App row: `profiles.id` = same uuid, no FK, upserted for EVERY sign-in in `app/api/auth/callback`. Status pending/probationary/member.
4. Data: Prisma only; Data API disabled. Prisma connects as table owner (BYPASSRLS): server code MUST check ownership and deadline itself. Phase 2 assumed this (Prisma in API routes), not role switching.
5. New: `submissions` (FK profiles, cascade), `apply_config` (one row: cycle, deadline; no row = closed), `profiles.github_login` (store lowercase, server-set). RLS (`supabase/submissions_rls.sql`, binds role `authenticated`): own row, open cycle only; may write only parts, hardest_problem (plus user_id, cycle on insert).
6. Env: `lib/env.ts` (zod). Server-only: `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`), `DATABASE_URL`, `DIRECT_URL`, `GITHUB_TOKEN`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` (setup in README).
7. Migrations: `prisma/migrations` (generate with `prisma migrate dev --create-only`; checks/triggers appended by hand). RLS in `supabase/`, rollback SQL in `prisma/manual/`.
8. WARNING: `npm run db:migrate*` use `.env.local` (may be production). For local work export DATABASE_URL and DIRECT_URL to 127.0.0.1 and call `npx prisma` directly.
9. Local DB: `supabase init --workdir /tmp/t30-sb` (once), `supabase db start --workdir /tmp/t30-sb`, URL postgresql://postgres:postgres@127.0.0.1:54322/postgres; then `npx prisma migrate deploy` and `npx prisma db execute --file supabase/submissions_rls.sql --schema prisma/schema.prisma`
10. Tests: `npm test` (node:test + tsx, `test/`). DB tests need `APPLY_TEST_DATABASE_URL=<local URL>`, else skipped. Also `npm run typecheck`, `lint`, `build`. Route tests import `test/route-harness.ts` (fake session, db, fetch).
11. Style: inline styles plus `t30-*` classes in `app/globals.css` (Tailwind 4 imported); per-page CSS like `app/profile/profile.css`. Anton + Space Mono, reduced-motion fallback.
12. Deploy order: apply the migration to a database BEFORE running this code against it (Prisma reads `profiles.github_login`).
13. GitHub link: own OAuth app (`GET /api/github/link` -> `/api/github/callback` -> `/apply?github=linked|denied|state|failed|unavailable|rate_limited`). Never enable GitHub as a Supabase sign-in provider.
14. `POST /api/apply/repo-check {repo_url}` -> `data.result`: verified (`repo`, `stats`), not_found, private, not_contributor, github_not_linked, checking, rate_limited (`retry_after` s). HTTP 401/422/429/502/503. Logic: `lib/github/repo-check.ts` (10 min in-memory cache).
