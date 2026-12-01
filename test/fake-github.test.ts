// The fake GitHub, checked against the app's real GitHub code.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { createFakeGitHub, type Outcome } from '../e2e/fake-github';
import { checkRepo, clearRepoCache, GitHubError } from '../lib/github/repo-check';
import { fetchVerifiedAccount } from '../lib/github/oauth';

const credentials = { token: 't', clientId: 'id', clientSecret: 'secret' };
const server = createFakeGitHub(credentials);
let base = '';

before(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  Object.assign(process.env, { E2E: '1', GITHUB_API_URL: base, GITHUB_OAUTH_URL: base });
  clearRepoCache();
});
after(() => {
  server.close();
});

const control = (path: string, body: object) =>
  fetch(`${base}/__control/${path}`, { method: 'POST', body: JSON.stringify(body) });

async function check(outcome: Outcome, pending?: number) {
  const name = `${outcome}-${pending ?? 0}`;
  assert.equal((await control('repo', { repo: `acme/${name}`, outcome, pending })).status, 200);
  return () => checkRepo({ owner: 'acme', name }, 'octo', credentials.token);
}

test('each outcome reaches the app as chosen', async () => {
  const expected: [Outcome, string][] = [
    ['verified', 'verified'],
    ['fork', 'verified'],
    ['private', 'private'],
    ['not_found', 'not_found'],
    ['not_contributor', 'not_contributor'],
    ['empty', 'not_contributor'],
    ['rate_limited', 'rate_limited'],
    ['pending', 'verified'],
  ];
  for (const [outcome, result] of expected) {
    const answer = await (await check(outcome))();
    assert.equal(answer.result, result, outcome);
    if (answer.result === 'verified') assert.equal(answer.is_fork, outcome === 'fork', outcome);
  }
  await assert.rejects(await check('server_error'), GitHubError);
});

test('statistics that stay pending answer "checking", then "verified"', async () => {
  // The app asks four times per check.
  const run = await check('pending', 4);
  assert.equal((await run()).result, 'checking');
  assert.equal((await run()).result, 'verified');
});

test('OAuth returns the state, and the code yields the chosen account once', async () => {
  await control('account', { login: 'Octo', id: 7 });
  const redirectUri = 'http://localhost:3100/api/github/callback';
  const query = new URLSearchParams({ client_id: 'id', redirect_uri: redirectUri, state: 's1' });
  const response = await fetch(`${base}/login/oauth/authorize?${query}`, { redirect: 'manual' });
  const location = new URL(response.headers.get('location')!);
  assert.deepEqual([location.origin + location.pathname, location.searchParams.get('state')], [redirectUri, 's1']);

  query.set('redirect_uri', 'not a url');
  assert.equal((await fetch(`${base}/login/oauth/authorize?${query}`, { redirect: 'manual' })).status, 400);

  const config = { ...credentials, origin: 'http://localhost:3100', redirectUri };
  const code = location.searchParams.get('code')!;
  assert.deepEqual(await fetchVerifiedAccount(code, config), { githubLogin: 'octo', githubId: '7' });
  await assert.rejects(fetchVerifiedAccount(code, config));
});
