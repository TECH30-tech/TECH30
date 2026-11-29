import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import { NextRequest } from 'next/server';
import { calls, mockFetch, ORIGIN, SECRETS, session, signIn, updates } from './route-harness';
import { profileSchema } from '@/lib/validations/profile';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function github(token: unknown = { access_token: 'user-access-token' }, user: unknown = { id: 583231, login: 'OctoCat', type: 'User' }) {
  mockFetch((url) => (url.pathname === '/login/oauth/access_token' ? json(token) : json(user)));
}

async function start() {
  const { GET } = await import('@/app/api/github/link/route');
  return GET();
}

async function callback(query: Record<string, string>, cookie?: string) {
  const { GET } = await import('@/app/api/github/callback/route');
  const url = `${ORIGIN}/api/github/callback?${new URLSearchParams(query)}`;
  const response = await GET(new NextRequest(url, { headers: cookie ? { cookie: `t30_github_state=${encodeURIComponent(cookie)}` } : {} }));
  const exposed = JSON.stringify([...response.headers]) + (await response.text());
  for (const secret of [...Object.values(SECRETS), 'user-access-token']) assert.ok(!exposed.includes(secret));
  return { response, to: response.headers.get('location')!.replace(ORIGIN, '') };
}

beforeEach(() => {
  updates.length = 0;
  github();
});

test('starting while logged out goes to the login page', async () => {
  session.user = null;
  const response = await start();
  assert.equal(response.headers.get('location'), `${ORIGIN}/login?redirectTo=/apply`);
  assert.equal(response.headers.get('set-cookie'), null);
});

test('start sends the member to GitHub with a state tied to them', async () => {
  const id = signIn(null);
  const response = await start();
  const to = new URL(response.headers.get('location')!);
  assert.equal(to.origin + to.pathname, 'https://github.com/login/oauth/authorize');
  assert.equal(to.searchParams.get('client_id'), 'client-id');
  assert.equal(to.searchParams.get('redirect_uri'), `${ORIGIN}/api/github/callback`);
  assert.equal(to.searchParams.get('scope'), null);
  const cookie = response.cookies.get('t30_github_state')!;
  assert.equal(cookie.value, `${id}:${to.searchParams.get('state')}`);
  const header = response.headers.get('set-cookie')!;
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=lax', 'Path=/api/github']) assert.ok(header.includes(flag), flag);
  assert.ok(!to.toString().includes(SECRETS.GITHUB_CLIENT_SECRET));
});

test('stores the verified login and id, and ignores typed names', async () => {
  const id = signIn(null);
  const { response, to } = await callback({ code: 'abc', state: 's1', login: 'someone-else', github_login: 'someone-else' }, `${id}:s1`);
  assert.equal(to, '/apply?github=linked');
  assert.deepEqual(updates, [{ id, githubLogin: 'octocat', githubId: '583231' }]);
  assert.equal(response.cookies.get('t30_github_state')?.value, '');
});

test('rejects a missing, wrong or borrowed state without calling GitHub', async () => {
  const id = signIn(null);
  const attempts: [Record<string, string>, string?][] = [
    [{ code: 'abc', state: 's1' }],
    [{ code: 'abc' }, `${id}:s1`],
    [{ code: 'abc', state: 'other' }, `${id}:s1`],
    [{ code: 'abc', state: 's1' }, `${crypto.randomUUID()}:s1`],
  ];
  for (const [query, cookie] of attempts) assert.equal((await callback(query, cookie)).to, '/apply?github=state');
  assert.equal(calls.length, 0);
  assert.equal(updates.length, 0);
});

test('logged out callback changes nothing', async () => {
  session.user = null;
  assert.equal((await callback({ code: 'abc', state: 's1' }, 'x:s1')).to, '/login?redirectTo=/apply');
  assert.equal(updates.length, 0);
});

test('cancelling on GitHub is reported', async () => {
  const id = signIn(null);
  assert.equal((await callback({ error: 'access_denied', state: 's1' }, `${id}:s1`)).to, '/apply?github=denied');
  assert.equal(updates.length, 0);
});

test('a bad code, organisation or odd login is not stored', async () => {
  const cases: [unknown, unknown][] = [
    [{ error: 'bad_verification_code' }, { id: 1, login: 'octocat', type: 'User' }],
    [{ access_token: 'user-access-token' }, { id: 1, login: 'some-org', type: 'Organization' }],
    [{ access_token: 'user-access-token' }, { id: 1, login: 'not a login', type: 'User' }],
    [{ access_token: 'user-access-token' }, { login: 'octocat', type: 'User' }],
    [{ access_token: 'user-access-token' }, { message: 'Bad credentials' }],
  ];
  for (const [token, user] of cases) {
    const id = signIn(null);
    github(token, user);
    assert.equal((await callback({ code: 'abc', state: 's1' }, `${id}:s1`)).to, '/apply?github=failed');
  }
  assert.equal(updates.length, 0);
});

test('unconfigured OAuth is reported', async () => {
  signIn(null);
  const { getEnv } = await import('@/lib/env');
  const env = getEnv();
  const secret = env.GITHUB_CLIENT_SECRET;
  env.GITHUB_CLIENT_SECRET = undefined;
  assert.equal((await start()).headers.get('location'), `${ORIGIN}/apply?github=unavailable`);
  env.GITHUB_CLIENT_SECRET = secret;
});

test('the profile API cannot set the GitHub login', () => {
  const parsed = profileSchema.parse({ name: 'Member', github_login: 'octocat', githubLogin: 'octocat' });
  assert.deepEqual(parsed, { name: 'Member' });
});
