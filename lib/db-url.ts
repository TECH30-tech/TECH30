// Prisma pool settings for the Supabase transaction pooler (port 6543).
//
// connection_limit=5: one server instance serves requests concurrently. With 1,
//   every query waits for the one before it, including queries inside Promise.all
//   and behind an open transaction, and the queue ends in pool timeouts (P2024).
//   Keep (instances x 5) below the pooler's client limit.
// pool_timeout=15: seconds a query waits for a free connection (Prisma's default
//   is 10), enough to ride out a cold start without hiding a real overload.
export const POOL_DEFAULTS = { connection_limit: 5, pool_timeout: 15 } as const;

/** Adds the defaults to a database URL. Values already in the URL win. */
export function withPoolDefaults(url: string): string {
  const missing = Object.entries(POOL_DEFAULTS).filter(([name]) => !new RegExp(`[?&]${name}=`).test(url));
  if (!missing.length) return url;
  // Appended as text: re-serialising the URL could re-encode the password.
  const query = missing.map(([name, value]) => `${name}=${value}`).join('&');
  return `${url}${url.includes('?') ? '&' : '?'}${query}`;
}
