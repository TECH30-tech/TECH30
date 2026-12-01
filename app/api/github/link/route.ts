import { NextResponse } from 'next/server';
import { githubOAuthConfig, STATE_COOKIE, STATE_COOKIE_PATH } from '@/lib/github/oauth';
import { githubOAuthUrl } from '@/lib/github/urls';
import { getEnv } from '@/lib/env';
import { rateLimit } from '@/lib/rate-limit';
import { getSessionUser } from '@/lib/supabase/server';

// Browser navigation: starts linking a GitHub account to the signed-in account.
export async function GET() {
  const origin = new URL(getEnv().NEXT_PUBLIC_APP_URL).origin;
  const redirect = (path: string) => {
    const response = NextResponse.redirect(new URL(path, origin));
    response.headers.set('Cache-Control', 'no-store');
    return response;
  };

  const user = await getSessionUser();
  if (!user) return redirect('/login?redirectTo=/apply');
  if (!rateLimit(`github-link:${user.id}`, { rpm: 10, burst: 5 }).allowed) {
    return redirect('/apply?github=rate_limited');
  }
  const config = githubOAuthConfig();
  if (!config) return redirect('/apply?github=unavailable');

  const state = crypto.randomUUID();
  const authorize = new URL(`${githubOAuthUrl()}/login/oauth/authorize`);
  authorize.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    state,
    allow_signup: 'false',
  }).toString();

  const response = redirect(authorize.toString());
  // Ties the answer to this browser and this account.
  response.cookies.set(STATE_COOKIE, `${user.id}:${state}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: origin.startsWith('https:'),
    path: STATE_COOKIE_PATH,
    maxAge: 600,
  });
  return response;
}
