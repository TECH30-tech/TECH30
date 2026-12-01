// Server only: GitHub OAuth, used to prove which GitHub account a member owns.
// This is not a sign-in method. No scopes are requested and the token is discarded.
import { z } from 'zod';
import { getEnv } from '@/lib/env';
import { githubApiUrl, githubOAuthUrl } from '@/lib/github/urls';

export const STATE_COOKIE = 't30_github_state';
export const STATE_COOKIE_PATH = '/api/github';

export function githubOAuthConfig() {
  const env = getEnv();
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) return null;
  const origin = new URL(env.NEXT_PUBLIC_APP_URL).origin;
  return {
    clientId: env.GITHUB_CLIENT_ID,
    clientSecret: env.GITHUB_CLIENT_SECRET,
    origin,
    redirectUri: `${origin}/api/github/callback`,
  };
}

const tokenSchema = z.object({ access_token: z.string().min(1) });
const userSchema = z.object({
  id: z.number().int().positive(),
  login: z.string().regex(/^[A-Za-z0-9-]{1,39}$/),
  type: z.literal('User'),
});

/**
 * Whoever authorised the code: lowercase login, plus the numeric id that stays the
 * same when the login is renamed. Throws on any failure.
 */
export async function fetchVerifiedAccount(
  code: string,
  config: NonNullable<ReturnType<typeof githubOAuthConfig>>,
): Promise<{ githubLogin: string; githubId: string }> {
  const tokenResponse = await fetch(`${githubOAuthUrl()}/login/oauth/access_token`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      redirect_uri: config.redirectUri,
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(8_000),
  });
  const { access_token } = tokenSchema.parse(await tokenResponse.json());

  const userResponse = await fetch(`${githubApiUrl()}/user`, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${access_token}`,
      'User-Agent': 'tech30-apply',
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(8_000),
  });
  if (!userResponse.ok) throw new Error('GitHub user lookup failed');
  const { id, login } = userSchema.parse(await userResponse.json());
  return { githubLogin: login.toLowerCase(), githubId: String(id) };
}
