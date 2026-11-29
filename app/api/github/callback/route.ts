import { NextResponse, type NextRequest } from 'next/server';
import { fetchVerifiedLogin, githubOAuthConfig, STATE_COOKIE, STATE_COOKIE_PATH } from '@/lib/github/oauth';
import { getEnv } from '@/lib/env';
import { logger } from '@/lib/logger';
import { prisma } from '@/lib/prisma';
import { rateLimit } from '@/lib/rate-limit';
import { getSessionUser } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const origin = new URL(getEnv().NEXT_PUBLIC_APP_URL).origin;
  const finish = (path: string) => {
    const response = NextResponse.redirect(new URL(path, origin));
    response.headers.set('Cache-Control', 'no-store');
    response.headers.set('Referrer-Policy', 'no-referrer');
    // One use only.
    response.cookies.set(STATE_COOKIE, '', { path: STATE_COOKIE_PATH, maxAge: 0 });
    return response;
  };

  const user = await getSessionUser();
  if (!user) return finish('/login?redirectTo=/apply');
  if (!rateLimit(`github-callback:${user.id}`, { rpm: 10, burst: 5 }).allowed) {
    return finish('/apply?github=rate_limited');
  }
  const config = githubOAuthConfig();
  if (!config) return finish('/apply?github=unavailable');

  const params = request.nextUrl.searchParams;
  const state = params.get('state');
  if (!state || request.cookies.get(STATE_COOKIE)?.value !== `${user.id}:${state}`) {
    return finish('/apply?github=state');
  }
  const code = params.get('code');
  if (!code) {
    return finish(`/apply?github=${params.get('error') === 'access_denied' ? 'denied' : 'failed'}`);
  }

  try {
    const githubLogin = await fetchVerifiedLogin(code, config);
    // OWNER: github_login is server-set; accounts must not be able to write it.
    await prisma.profile.update({ where: { id: user.id }, data: { githubLogin } });
  } catch (error) {
    logger.warn('github_link_failed', { errorName: error instanceof Error ? error.name : 'UnknownError' });
    return finish('/apply?github=failed');
  }
  return finish('/apply?github=linked');
}
