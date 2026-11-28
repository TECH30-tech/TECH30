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

## Notes

- The membership card (`app/profile/ProfileClient.tsx`, `app/lib/canvas.ts`, `app/lib/sigils.ts`, `SigilEditor`) is intentionally unchanged.
- Archived the old backend UI in `_archive/`; delete that folder when you are sure you no longer need it.
