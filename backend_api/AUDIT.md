# Socializ — Engineering & Security Audit

**Date:** 2026-05-31
**Scope:** Full codebase review (architecture, correctness, security, operational readiness).
**Method:** Read of every source file; `tsc --noEmit`, `next lint`, and `next build` all green; inspection of the compiled client bundle (`.next/static`) to confirm runtime behaviour, not just compilation.

---

## Verdict

**Not production-ready as originally received** — one showstopper broke browser authentication entirely, and several security gaps needed closing. After the fixes described below (applied with your approval), the app is in a deployable state for a single-instance deployment, with the remaining items in the "Outstanding" list to be addressed before scaling or handling sensitive data.

The architecture is sound: a clean `/api/*` boundary, a single typed route wrapper (`defineRoute`), centralized error translation, structured logging, and a strict TypeScript setup. The problems were in the details, not the design.

---

## Severity summary

| # | Severity | Issue | Status |
|---|----------|-------|--------|
| 1 | 🔴 Critical | Browser env validation crash breaks all client-side auth | **Fixed** |
| 2 | 🟠 High | Open redirect via `next` in OAuth callback | **Fixed** |
| 3 | 🟠 High | Open redirect via `redirectTo` in login form | **Fixed** |
| 4 | 🟡 Medium | Rate-limit key trusts spoofable `x-forwarded-for` | **Fixed (partial)** |
| 5 | 🟡 Medium | CSP allowed `'unsafe-eval'` | **Fixed** |
| 6 | 🟢 Low | Dead code: unused service-role admin client | **Fixed (removed)** |
| 7 | 🟡 Medium | Live secrets / weak DB password in `.env.local` | **Outstanding (ops)** |
| 8 | 🟡 Medium | Unauthenticated PII on `/api/membership/[id]` and `/api/leaderboard` | **Accepted by design** |
| 9 | 🟢 Low | No CSRF defense-in-depth beyond SameSite cookies | **Outstanding** |
| 10 | 🟢 Low | No tests, CI, or error tracking | **Outstanding (acknowledged)** |

---

## Findings (detail)

### 1. 🔴 Browser env validation crash — all client auth broken *(Fixed)*

`lib/supabase/client.ts` called `getEnv()` from `lib/env.ts`. That Zod schema requires server-only secrets (`DATABASE_URL`, and treats several other keys as required). Because the browser client is bundled for the browser, this validation shipped to the client — confirmed by finding both the `"Invalid environment variables"` string and `DATABASE_URL` in `.next/static/chunks/app/(auth)/login/…`.

In the browser, `process.env` does not contain those server vars, so `getEnv()` threw on every call. That meant:

- `LoginForm` → `signInWithPassword` threw on submit.
- `GoogleLoginButton` → threw on click.
- `useUser` hook → threw on mount, breaking any page that consumes it.

`tsc` and `next build` did **not** catch this because the error only fires at browser runtime.

**Fix:** Rewrote `lib/supabase/client.ts` to read `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` directly from `process.env` (which Next inlines into the client bundle) and to throw a clear error only if those two public vars are missing. The server-side `getEnv()` loader is untouched and still validates the full schema on the server.

**Verified:** Rebuilt; confirmed `"Invalid environment variables"` and `DATABASE_URL` no longer appear in any client chunk.

### 2. 🟠 Open redirect — OAuth callback `next` param *(Fixed)*

`app/api/auth/callback/route.ts` did `NextResponse.redirect(\`${origin}${next}\`)` with an unvalidated `next` query param. A value like `next=.evil.com/path` produces `https://app.com.evil.com/path` — a different host — enabling phishing redirects after a real login.

**Fix:** Added a `safeNext()` guard that only accepts same-origin relative paths (must start with `/`, must not start with `//` or `/\`), defaulting to `/dashboard` otherwise.

### 3. 🟠 Open redirect — login `redirectTo` param *(Fixed)*

`components/auth/LoginForm.tsx` passed `params.get('redirectTo')` straight into `router.push()`, which accepts absolute URLs.

**Fix:** Same relative-path guard applied before `router.push`.

### 4. 🟡 Rate-limit key uses spoofable client IP *(Fixed, partial)*

`clientIp()` in `lib/http.ts` read the leftmost entry of `x-forwarded-for`, which the client fully controls. An attacker could rotate that header to evade per-IP limits.

**Fix:** Now prefers `x-real-ip` (a single value set by the trusted proxy/edge) and falls back to `x-forwarded-for` only when it's absent. Documented in code that this still assumes a proxy that overwrites these headers; a direct-to-Node deployment remains spoofable. A robust fix requires keying on a configured trusted-hop count, which is deployment-specific.

### 5. 🟡 CSP allowed `'unsafe-eval'` *(Fixed)*

`next.config.mjs` `script-src` included `'unsafe-eval'`, which a production Next build does not require. Removed it. `'unsafe-inline'` is retained for now because Next injects inline bootstrap scripts without nonces; moving to a nonce-based CSP (via middleware) is the recommended next step to drop `'unsafe-inline'` too.

### 6. 🟢 Dead code — unused admin client *(Fixed, removed)*

`lib/supabase/admin.ts` (service-role client) was never imported anywhere. Keeping an unused god-mode client around is a needless footgun. Removed it. `SUPABASE_SERVICE_ROLE_KEY` remains optional in the env schema and is documented as currently unused.

### 7. 🟡 Live secrets and weak DB password in `.env.local` *(Outstanding — ops)*

`.env.local` contains a real Supabase **service-role key** and a real database password (`Iloveyouyuvrajbhaiya`). The file is correctly gitignored, so it will not be committed. However:

- The password is weak and personal; rotate it to a long random secret before production.
- The service-role key is highly privileged (bypasses RLS). Since the app no longer uses it, consider not provisioning it in the runtime environment at all.
- Treat the current values as compromised (they have been read during this audit) and rotate both in the Supabase dashboard.

No code change; this is an operational action for you.

### 8. 🟡 Unauthenticated PII endpoints *(Accepted by design)*

`/api/membership/[id]` (public) returns name, branch, year, interests, and joined communities; `/api/leaderboard` (public) returns user UUIDs and display names. Per your decision, the membership card is intentionally shareable without login, so these stay public.

Residual risk to be aware of: membership IDs (`SLZ-YYYYMM-XXXXX`, 5 chars from a 32-symbol alphabet) are enumerable in principle, and the 120 rpm limit is generous for scraping. Recommendations if this ever matters: keep only the fields a shared card truly needs, and consider returning a stable opaque ID instead of the raw `auth.users` UUID in the leaderboard.

### 9. 🟢 CSRF defense-in-depth *(Outstanding)*

State-changing routes (`POST`/`PATCH` on profile, tickets, communities, membership) authenticate via Supabase cookies. Supabase SSR cookies default to `SameSite=Lax`, which blocks the common cross-site cases, and the JSON-only API plus same-origin `connect-src` CSP reduce exposure further. For defense-in-depth on a production deployment, consider an explicit origin/referer check or a CSRF token on mutating routes.

### 10. 🟢 No tests, CI, or error tracking *(Outstanding — acknowledged)*

No automated tests, no CI pipeline, and logging is JSON to stdout with no aggregator/error tracker wired up. Recommended before production: Vitest + a GitHub Actions workflow running `typecheck`, `lint`, `build`; and an error tracker (e.g. Sentry) fed from `lib/logger.ts`.

---

## Things that were already done well

- Single typed route wrapper (`defineRoute`) with consistent `{ data, error, requestId }` contract and centralized translation of `HttpError`, Prisma known errors, and Zod errors.
- Strict TypeScript; `tsc`, `lint`, and `build` all pass clean.
- Prisma schema is well-normalized with sensible indexes, cascade deletes, and snake_case DB mapping; a real migration is committed.
- Membership ID generation handles unique collisions with bounded retries.
- Security headers (HSTS, frame-deny, nosniff, referrer policy, permissions policy) are present.
- Auth enforced in two layers: edge middleware for page prefixes plus per-route checks in `defineRoute`.
- Param validation on `[id]` routes happens before any DB call.

---

## Pre-production checklist

- [ ] Rotate the database password and service-role key; use a strong random DB password.
- [ ] Set `NEXT_PUBLIC_APP_URL` to the production origin and register the production OAuth callback URL in Supabase.
- [ ] Move the rate limiter to a shared store (Upstash/Redis) before running more than one instance.
- [ ] Add Vitest + CI (`typecheck` / `lint` / `build`) and an error tracker.
- [ ] Confirm the deployment proxy overwrites `x-real-ip` / `x-forwarded-for` (so rate-limit keys can't be spoofed).
- [ ] Decide whether to tighten the public membership/leaderboard payloads.
- [ ] Consider a nonce-based CSP to drop `'unsafe-inline'` from `script-src`.

---

## Changes applied in this pass

| File | Change |
|------|--------|
| `lib/supabase/client.ts` | Read `NEXT_PUBLIC_*` directly instead of full server env schema (fixes critical client crash). |
| `app/api/auth/callback/route.ts` | Added `safeNext()` relative-path guard for the `next` redirect param. |
| `components/auth/LoginForm.tsx` | Validate `redirectTo` is a same-origin relative path before `router.push`. |
| `lib/http.ts` | Prefer `x-real-ip` over spoofable `x-forwarded-for` for rate-limit keying. |
| `next.config.mjs` | Removed `'unsafe-eval'` from CSP `script-src`. |
| `lib/supabase/admin.ts` | Deleted (unused service-role client). |
| `README.md`, source comments/copy | Documentation cleanup (limitations, public-endpoint note, stale `next.config` reference). |

All changes verified with `npm run typecheck`, `npm run lint`, and `npm run build` (green), plus a client-bundle inspection confirming the env validation no longer ships to the browser.
