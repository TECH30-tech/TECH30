import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { getEnv } from '@/lib/env';
import { devAuthEmail } from '@/lib/dev-auth';

interface CookieToSet {
  name: string;
  value: string;
  options: CookieOptions;
}

export const createServerSupabaseClient = async () => {
  const env = getEnv();
  const cookieStore = await cookies();
  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet: CookieToSet[]) => {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // setAll called from a Server Component; middleware handles refresh.
        }
      },
    },
  });
};

export interface SessionUser {
  id: string;
  email: string | null;
}

/**
 * Signed-in user from the verified session JWT, deduped per request.
 * getClaims() checks the signature locally when the project uses asymmetric
 * JWT keys (no round trip to Supabase Auth) and falls back to a network check
 * otherwise. Roles/status are NOT in the token: check those against the DB.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const devEmail = devAuthEmail();
  if (devEmail) {
    // Dev only: act as an existing profile. Never creates one.
    const { prisma } = await import('@/lib/prisma');
    const profile = await prisma.profile.findUnique({ where: { email: devEmail }, select: { id: true, email: true } });
    if (!profile) console.warn(`DEV_AUTH_EMAIL matches no profile: ${devEmail}. Sign in with Google once to create it.`);
    return profile;
  }
  const supabase = await createServerSupabaseClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  return { id: claims.sub, email: typeof claims.email === 'string' ? claims.email : null };
});
