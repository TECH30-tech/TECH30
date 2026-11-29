import { createClient } from '@supabase/supabase-js';
import { getEnv } from '@/lib/env';

/**
 * Service-role Supabase client. Only available when SUPABASE_SERVICE_ROLE_KEY
 * is set. This client bypasses RLS and must never be exposed to the browser.
 */
export function createAdminSupabaseClient() {
  const env = getEnv();
  if (!env.SUPABASE_SERVICE_ROLE_KEY) {
    return null;
  }
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
