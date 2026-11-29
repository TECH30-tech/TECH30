# TECH30

Member portal for the KIIT tech society.

One Next.js app on one port:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Commands

- `npm run dev` – start the dev server (port 3000)
- `npm run build` – production build
- `npm run start` – production server
- `npm run typecheck` – TypeScript check
- `npm run lint` – ESLint
- `npm run db:migrate -- --name <name>` – create a Prisma migration
- `npm run db:migrate:deploy` – deploy migrations
- `npm run db:seed` – seed the database
- `npm run db:studio` – open Prisma Studio

## Auth setup

- Supabase project with Google OAuth provider enabled.
- Site URL / redirect: `http://localhost:3000/api/auth/callback`.
- Email provider disabled in Supabase.
- Run `supabase/make_admin.sql` by hand to promote the first admin.

## GitHub setup (/apply)

Add these to `.env.local` (and to the host's environment). All three are server-only.

| Variable | Where it comes from |
|---|---|
| `GITHUB_TOKEN` | GitHub → Settings → Developer settings → Fine-grained tokens. Repository access: **Public repositories (read-only)**, no other permission. |
| `GITHUB_CLIENT_ID` | A GitHub **OAuth App** (Developer settings → OAuth Apps). |
| `GITHUB_CLIENT_SECRET` | Generated on the same OAuth App. |

- OAuth App callback URL: `<NEXT_PUBLIC_APP_URL>/api/github/callback`, for example `http://localhost:3000/api/github/callback`. Use one app per environment.
- This only links a GitHub account to a signed-in member. Do **not** enable GitHub as a sign-in provider in Supabase.

## Applications (/apply)

- `SUBMISSION_DEADLINE`: server-only, ISO 8601 with an offset, for example `2027-01-31T23:59:59+05:30`. Missing or malformed means no writes.
- The database also needs the cycle and a deadline (read by Row Level Security). Writes are allowed only while **both** deadlines are in the future, so keep them equal:

  ```sql
  INSERT INTO apply_config (cycle, deadline) VALUES (1, '2027-01-31 23:59:59+05:30')
  ON CONFLICT (id) DO UPDATE SET cycle = excluded.cycle, deadline = excluded.deadline;
  ```

- Re-run `supabase/submissions_rls.sql` after it changes, and `supabase/enable_rls.sql` after any migration that adds a table.

### Settings added by /apply

| Setting | Where | Required for |
|---|---|---|
| `GITHUB_TOKEN` | environment, server only | repository checks |
| `GITHUB_CLIENT_ID` | environment, server only | linking GitHub |
| `GITHUB_CLIENT_SECRET` | environment, server only | linking GitHub |
| `SUBMISSION_DEADLINE` | environment, server only | any write |
| Cycle number | **database**: the `apply_config` row, not an environment variable | any write |

`NEXT_PUBLIC_APP_URL` (already used by sign-in) must be the exact public origin: the GitHub callback is `<NEXT_PUBLIC_APP_URL>/api/github/callback`.

### Database changes and rollback

Migrations `*_add_submissions` and `*_harden_submissions`, then `supabase/submissions_rls.sql`. Apply them before deploying code that uses them.

Rollbacks delete data. Back up first, deploy the previous code, then run one file with
`npx dotenv -e .env.local -- prisma db execute --file <file> --schema prisma/schema.prisma`:

- `prisma/manual/rollback_harden_submissions.sql`: only the hardening migration.
- `prisma/manual/rollback_add_submissions.sql`: everything /apply added, including all submissions.

## Notes

- The membership card (`app/profile/ProfileClient.tsx`, `app/lib/canvas.ts`, `app/lib/sigils.ts`, `SigilEditor`) is intentionally unchanged.
- One-off manual SQL lives in `prisma/manual/` (e.g. `2026-rebrand-slug.sql` for the hidden communities table). Run these by hand in the Supabase SQL editor when needed; do not convert them to Prisma migrations.
- Archived the old backend UI in `_archive/`; delete that folder when you are sure you no longer need it.
