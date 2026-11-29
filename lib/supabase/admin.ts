import { createClient } from '@supabase/supabase-js';
import { getEnv } from '@/lib/env';

/**
 * Server-only Supabase client for admin actions (e.g. deleting auth users).
 * Prefers the new `SUPABASE_SECRET_KEY` (`sb_secret_…`) and falls back to the
 * legacy `SUPABASE_SERVICE_ROLE_KEY`. This client bypasses RLS and must never
 * be exposed to the browser.
 */
export function createAdminSupabaseClient() {
  const env = getEnv();
  const secretKey = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secretKey) {
    return null;
  }
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
