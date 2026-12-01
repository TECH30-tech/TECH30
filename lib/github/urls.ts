// Where GitHub lives. The overrides exist only for the E2E fake server and are
// ignored in production, so credentials cannot be redirected there.
type Env = Record<string, string | undefined>;

function pick(env: Env, override: string | undefined, real: string) {
  const testing = env.E2E === '1' && env.NODE_ENV !== 'production';
  return (testing && override) || real;
}

export const githubApiUrl = (env: Env = process.env) => pick(env, env.GITHUB_API_URL, 'https://api.github.com');
export const githubOAuthUrl = (env: Env = process.env) => pick(env, env.GITHUB_OAUTH_URL, 'https://github.com');
