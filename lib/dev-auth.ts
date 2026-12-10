// Local-only sign-in bypass. Two gates, both required: `next dev` (NODE_ENV is
// always "production" under `next build` / `next start` and on Vercel) and
// DEV_AUTH_EMAIL set in .env.local. The app then acts as that existing profile.
export function devAuthEmail(env: Record<string, string | undefined> = process.env): string | null {
  if (env.NODE_ENV !== 'development') return null;
  return env.DEV_AUTH_EMAIL?.trim().toLowerCase() || null;
}
