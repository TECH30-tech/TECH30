type CspEnv = Partial<Record<'NODE_ENV' | 'E2E' | 'NEXT_PUBLIC_SUPABASE_URL', string>>;

// Named one by one so Next can inline them at build time.
const runtimeEnv = (): CspEnv => ({
  NODE_ENV: process.env.NODE_ENV,
  E2E: process.env.E2E,
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
});

export function buildCsp(nonce: string, env: CspEnv = runtimeEnv()): string {
  const isDev = env.NODE_ENV === 'development';
  // E2E only: the local Supabase stack is not under *.supabase.co.
  const testing = env.E2E === '1' && env.NODE_ENV !== 'production';
  const local = testing && env.NEXT_PUBLIC_SUPABASE_URL;
  const localSource = local ? ` ${new URL(local).origin}` : '';
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "font-src 'self' data:",
    `connect-src 'self' https://*.supabase.co wss://*.supabase.co${localSource}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}
