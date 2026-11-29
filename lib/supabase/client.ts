import { createBrowserClient } from '@supabase/ssr';

// Browser client. Used ONLY for auth in this codebase: every data read goes
// through `/api/*` routes that hit Prisma server-side.
//
// We read the public vars directly off process.env so Next inlines them into
// the client bundle. Do NOT call the server-side env loader (lib/env.ts) here:
// its schema requires server-only secrets (DATABASE_URL, service-role key)
// that are absent in the browser, so validating it client-side would throw.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabasePublishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const createClient = () => {
  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'
    );
  }
  return createBrowserClient(supabaseUrl, supabasePublishableKey);
};
