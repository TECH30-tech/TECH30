# TECH30 API

Centralized landing platform connecting multiple community products (KIIT Hub, TECH30 Games).

## Stack

- Next.js 14 (App Router) + TypeScript (strict)
- **Prisma** ORM on Postgres (hosted via Supabase)
- **Supabase Auth** (email + Google OAuth). Postgres is accessed via Prisma; Supabase is used only for auth.
- Tailwind CSS + shadcn-style UI primitives
- React Hook Form + Zod
- Zustand
- html2canvas for membership card export

## Architecture

```
Browser ──► Next.js (App Router)
              │
              ├── Server Components / Route Handlers
              │       │
              │       ├── Supabase SSR (cookie-based auth ONLY)
              │       └── Prisma  ────► Postgres (Supabase)
              │
              └── /api/* JSON routes (return { data, error, requestId })
```

- **All data access goes through `/api/*`.** The browser never queries Postgres directly. The Supabase browser client is used solely for `auth.*` calls.
- **No RLS.** Authorisation is enforced in each route handler via the `defineRoute({ auth: true })` wrapper. RLS was dropped to avoid a dual source of truth between Prisma migrations and Supabase SQL policies.
- **Profile bootstrap** happens in the OAuth callback (`app/api/auth/callback`) via an idempotent `prisma.profile.upsert`. No DB trigger.

## Operational features

- **Env validation** at boot (`lib/env.ts`, Zod schema). Missing or invalid env crashes loudly with a list of failing keys. This runs server-side only; the browser Supabase client (`lib/supabase/client.ts`) reads `NEXT_PUBLIC_*` vars directly.
- **Security headers**: HSTS, X-Frame-Options DENY, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, CSP. Configured in `next.config.mjs`.
- **Rate limiting**: in-memory token bucket per `(method, path, IP)`. Default 60 rpm; route handlers can override. Single-instance only; move to Redis/Upstash before horizontal scaling.
- **Structured logging** (`lib/logger.ts`): single-line JSON, levels, request IDs propagated through `defineRoute`.
- **API contract**: every route returns `{ data, error, requestId }`. `defineRoute` wraps handlers and translates `HttpError`, Prisma known errors, and Zod errors into typed responses.
- **Param validation**: `/api/membership/[id]` validates the `T30-…` (and legacy `SLZ-…`) format before any DB call. Add `paramsSchema` for new `[id]` routes.
- **Auth-protected middleware** at the edge (`middleware.ts`) plus per-route auth in `defineRoute`.
- **Health endpoint** at `/api/health` that pings Postgres via Prisma.

## Setup

1. Install deps (runs `prisma generate` post-install):
   ```bash
   npm install
   ```

2. Configure environment:
   ```bash
   cp .env.local.example .env.local
   ```
   Fill in **all** of:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Supabase Settings → API)
   - `DATABASE_URL` (pgbouncer, port 6543) and `DIRECT_URL` (direct, port 5432) from Supabase Settings → Database → Connection string
   - `NEXT_PUBLIC_APP_URL` (e.g. `http://localhost:3000`)

   `SUPABASE_SERVICE_ROLE_KEY` is optional and currently unused by the app; set it only if you add server-side admin operations.

3. Apply the schema:
   ```bash
   npm run db:migrate -- --name init
   npm run db:seed
   ```

4. Enable Google OAuth in Supabase Auth → Providers. Add the redirect URL:
   ```
   http://localhost:3000/api/auth/callback
   ```

5. Run the dev server:
   ```bash
   npm run dev
   ```

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start dev server |
| `npm run build` | `prisma generate` + `next build` |
| `npm run start` | Production server |
| `npm run typecheck` | TypeScript only |
| `npm run lint` | next lint |
| `npm run db:migrate` | Create and apply a dev migration |
| `npm run db:migrate:deploy` | Apply pending migrations (CI/prod) |
| `npm run db:seed` | Seed communities |
| `npm run db:studio` | Open Prisma Studio |

## Layout

- `app/`: App Router pages and route handlers
- `app/(auth)/`: auth routes
- `app/(dashboard)/`: protected pages
- `app/api/`: JSON API routes (all use `defineRoute`)
- `components/`: feature components grouped by domain plus `ui/` primitives
- `lib/`: Prisma client, Supabase wrappers (auth only), env, logger, rate-limit, http wrapper, validations, utils, constants
- `prisma/`: `schema.prisma` and `seed.ts`
- `types/`: domain types (Prisma types are imported directly where needed)
- `store/`, `hooks/`: Zustand stores and client hooks
- `middleware.ts`: edge auth gate

## Conventions

- Route handlers use `defineRoute(handler, { auth, rateLimit, paramsSchema })`. Throw `HttpError` / `notFound()` / `badRequest()` / `validate()` from `@/lib/http` to short-circuit.
- Server Components by default. `"use client"` only at the boundary that needs it.
- Membership IDs: `T30-YYYYMM-XXXXX` (5-char nanoid from a 32-symbol alphabet; legacy `SLZ-` IDs remain valid).
- Domain types in `types/` are the API contract; Prisma types stay server-side and are mapped at the route boundary.

## Known limitations

- **Rate limiter is in-memory.** Move to Upstash/Redis before scaling beyond one instance.
- **No automated tests or CI.** Add Vitest + GitHub Actions before relying on it in production.
- **No error tracking or tracing.** `logger.ts` writes JSON to stdout; wire it to your aggregator of choice.
- **`auth.users` is not modelled in Prisma.** `Profile.id` matches `auth.users.id` by convention, validated at the app layer.
- **`/api/membership/[id]` and `/api/leaderboard` are public** and return profile data (name, branch, year, interests) by design, so the membership card can be shared without a login. Treat these fields as public.
