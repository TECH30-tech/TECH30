// Only allow same-origin redirects. Resolve against our origin and compare,
// because the URL parser strips tabs/newlines: "/\t/evil.com" becomes
// "//evil.com" and would change the host if we only checked prefixes.
export function safeNext(value: string | null, origin: string): string {
  if (value?.startsWith('/')) {
    try {
      const url = new URL(value, origin);
      if (url.origin === origin) return url.pathname + url.search + url.hash;
    } catch {
      // fall through
    }
  }
  return '/profile';
}
