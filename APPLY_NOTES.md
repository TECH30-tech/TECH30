# /apply notes (read first; AGENTS.md rules still apply)
1. Stack: Next.js 16.4.6 App Router, React 19, TS strict, npm. Read `node_modules/next/dist/docs/` before coding. `lib/` and `app/` are separate roots.
2. Auth: Supabase Auth, Google only (`@supabase/ssr`). Pages: `getSessionUser()` (`lib/supabase/server.ts`). APIs: `defineRoute` (`lib/http.ts`: auth, zod, rate limit, `{data,error}`, snake_case).
3. Account: `auth.users.id` (uuid). App row: `profiles.id` = same uuid, no FK, upserted for EVERY sign-in in `app/api/auth/callback`. Status pending/probationary/member.
4. Data: Prisma only; Data API disabled. Prisma connects as table owner (BYPASSRLS): server code MUST check ownership and deadline itself.
5. New: `submissions` (FK profiles, cascade), `apply_config` (one row: cycle, deadline; no row = closed), `profiles.github_login` (store lowercase, server-set).
6. RLS (`supabase/submissions_rls.sql`, binds role `authenticated`): own row, open cycle only; may write only parts, hardest_problem (plus user_id, cycle on insert).
7. Env: `lib/env.ts` (zod). Server-only: `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`), `DATABASE_URL`, `DIRECT_URL`. `GITHUB_TOKEN` not added yet. Clients: `lib/supabase/{server,client,admin}.ts`.
8. Migrations: `prisma/migrations` (generate with `prisma migrate dev --create-only`; checks/triggers appended by hand). RLS in `supabase/`, rollback SQL in `prisma/manual/`.
9. WARNING: `npm run db:migrate*` use `.env.local` (may be production). For local work export DATABASE_URL and DIRECT_URL to 127.0.0.1 and call `npx prisma` directly.
10. Local DB: `supabase init --workdir /tmp/t30-sb` (once), `supabase db start --workdir /tmp/t30-sb`; URL postgresql://postgres:postgres@127.0.0.1:54322/postgres
11. Then: `npx prisma migrate deploy` and `npx prisma db execute --file supabase/submissions_rls.sql --schema prisma/schema.prisma`
12. Tests: `npm test` (node:test + tsx, `test/`). DB tests need `APPLY_TEST_DATABASE_URL=<local URL>`, else skipped. Also `npm run typecheck`, `lint`, `build`.
13. Style: inline styles plus `t30-*` classes in `app/globals.css` (Tailwind 4 imported); per-page CSS like `app/profile/profile.css`. Anton + Space Mono, reduced-motion fallback.
14. Deploy order: apply the migration to a database BEFORE running this code against it (Prisma reads `profiles.github_login`).
