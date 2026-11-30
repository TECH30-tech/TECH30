import assert from 'node:assert/strict';
import test, { beforeEach, mock } from 'node:test';
import { calls, mockFetch, post, SECRETS, session, signIn } from './route-harness';
import { clearRepoCache } from '@/lib/github/repo-check';

interface Fake {
  repo?: () => Response;
  total?: () => Response;
  mine?: () => Response;
  languages?: () => Response;
  stats?: () => Response;
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(status === 204 ? null : JSON.stringify(body), { status, headers });

// GitHub's pagination header for per_page=1: the last page number is the count.
const commits = (count: number) =>
  json(count ? [{}] : [], 200, count > 1
    ? { link: `<https://api.github.com/repositories/1/commits?per_page=1&page=2>; rel="next", <https://api.github.com/repositories/1/commits?per_page=1&page=${count}>; rel="last"` }
    : {});

const repoBody = (extra: object = {}) => ({
  full_name: 'Acme/Rocket',
  private: false,
  visibility: 'public',
  fork: false,
  pushed_at: '2026-11-01T10:00:00Z',
  ...extra,
});

const statsBody = [
  { total: 10, author: { login: 'teammate' } },
  { total: 30, author: { login: 'OctoCat' } },
  { total: 5, author: null },
];

function github(fake: Fake = {}) {
  mockFetch((url) => {
    assert.equal(url.origin, 'https://api.github.com');
    if (url.pathname.endsWith('/stats/contributors')) return (fake.stats ?? (() => json(statsBody)))();
    if (url.pathname.endsWith('/languages')) return (fake.languages ?? (() => json({ TypeScript: 900, CSS: 100 })))();
    if (url.pathname.endsWith('/commits')) {
      return url.searchParams.has('author') ? (fake.mine ?? (() => commits(30)))() : (fake.total ?? (() => commits(120)))();
    }
    return (fake.repo ?? (() => json(repoBody())))();
  });
}

async function check(repoUrl: unknown = 'github.com/acme/rocket', headers?: Record<string, string>) {
  const { POST } = await import('@/app/api/apply/repo-check/route');
  // A fresh address each time keeps the per-IP limit out of these tests.
  const response = await POST(post('/api/apply/repo-check', { repo_url: repoUrl }, { 'x-real-ip': crypto.randomUUID(), ...headers }));
  const text = await response.text();
  for (const secret of Object.values(SECRETS)) {
    assert.ok(!text.includes(secret), 'secret in response body');
    assert.ok(!JSON.stringify([...response.headers]).includes(secret), 'secret in response headers');
  }
  const body = JSON.parse(text);
  return { status: response.status, data: body.data, error: body.error };
}

beforeEach(() => {
  clearRepoCache();
  signIn();
  github();
});

test('401 when logged out, without calling GitHub', async () => {
  session.user = null;
  const res = await check();
  assert.equal(res.status, 401);
  assert.equal(res.error.code, 'unauthorized');
  assert.equal(calls.length, 0);
});

test('403 for a cross-origin request', async () => {
  assert.equal((await check(undefined, { origin: 'https://evil.test' })).status, 403);
  assert.equal(calls.length, 0);
});

test('422 for a URL that is not a repository', async () => {
  for (const bad of ['https://evil.test/a/b', 'github.com/a/b/c', 42, null]) {
    signIn();
    assert.equal((await check(bad)).status, 422, String(bad));
  }
  assert.equal(calls.length, 0);
});

test('github_not_linked, even if the request supplies a username', async () => {
  signIn(null);
  const { POST } = await import('@/app/api/apply/repo-check/route');
  const response = await POST(
    post('/api/apply/repo-check', { repo_url: 'github.com/acme/rocket', github_login: 'octocat', username: 'octocat' }),
  );
  assert.deepEqual((await response.json()).data, { result: 'github_not_linked' });
  assert.equal(calls.length, 0);
});

test('verified, with stats for the linked login', async () => {
  const res = await check('https://github.com/acme/rocket.git/');
  assert.equal(res.status, 200);
  assert.deepEqual(res.data, {
    result: 'verified',
    repo: { owner: 'Acme', name: 'Rocket' },
    is_fork: false,
    stats: {
      languages: { TypeScript: 900, CSS: 100 },
      contributors: [
        { login: 'OctoCat', commits: 30 },
        { login: 'teammate', commits: 10 },
      ],
      total_commits: 120,
      account_commits: 30,
      commit_share: 0.25,
      last_pushed_at: '2026-11-01T10:00:00Z',
    },
  });
  assert.ok(calls.some((c) => c.url.includes('author=octocat')));
  assert.ok(calls.every((c) => new Headers(c.init?.headers).get('authorization') === `Bearer ${SECRETS.GITHUB_TOKEN}`));
});

test('a fork is flagged, not blocked', async () => {
  github({ repo: () => json(repoBody({ fork: true })) });
  const { data } = await check();
  assert.deepEqual([data.result, data.is_fork], ['verified', true]);
});

test('a single commit has no pagination header', async () => {
  github({ total: () => commits(1), mine: () => commits(1) });
  const { data } = await check();
  assert.equal(data.stats.total_commits, 1);
  assert.equal(data.stats.commit_share, 1);
});

test('statistics may be empty', async () => {
  github({ stats: () => json(null, 204) });
  const { data } = await check();
  assert.equal(data.result, 'verified');
  assert.deepEqual(data.stats.contributors, []);
});

test('not_found', async () => {
  for (const status of [404, 451]) {
    clearRepoCache();
    github({ repo: () => json({ message: 'Not Found' }, status) });
    assert.deepEqual((await check()).data, { result: 'not_found' });
    assert.equal(calls.length, 1);
  }
});

test('private', async () => {
  for (const extra of [{ private: true, visibility: 'private' }, { visibility: 'internal' }]) {
    clearRepoCache();
    github({ repo: () => json(repoBody(extra)) });
    assert.deepEqual((await check()).data, { result: 'private' });
    assert.equal(calls.length, 1);
  }
});

test('not_contributor when the linked login has no commits', async () => {
  github({ mine: () => commits(0) });
  assert.deepEqual((await check()).data, { result: 'not_contributor' });
  assert.ok(!calls.some((c) => c.url.includes('/stats/')));
});

test('not_contributor for an empty repository', async () => {
  const empty = () => json({ message: 'Git Repository is empty.' }, 409);
  github({ total: empty, mine: empty });
  assert.deepEqual((await check()).data, { result: 'not_contributor' });
});

test('rate_limited for every form of GitHub limit, never cached', async () => {
  const reset = String(Math.floor(Date.now() / 1000) + 120);
  const limits: [() => Response, number][] = [
    [() => json({}, 429, { 'retry-after': '30' }), 30],
    [() => json({}, 403, { 'retry-after': '45' }), 45],
    [() => json({}, 403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': reset }), 120],
    [() => json({ message: 'You have exceeded a secondary rate limit.' }, 403), 60],
  ];
  for (const [repo, seconds] of limits) {
    signIn();
    github({ repo });
    const { status, data } = await check();
    assert.equal(status, 200);
    assert.equal(data.result, 'rate_limited');
    assert.ok(Math.abs(data.retry_after - seconds) <= 2, `${data.retry_after} vs ${seconds}`);
  }
  github();
  assert.equal((await check()).data.result, 'verified');
});

test('rate_limited part way through', async () => {
  github({ languages: () => json({}, 429, { 'retry-after': '5' }) });
  assert.deepEqual((await check()).data, { result: 'rate_limited', retry_after: 5 });
});

test('202 then ready within the retries', async () => {
  let attempts = 0;
  github({ stats: () => (++attempts < 3 ? json({}, 202) : json(statsBody)) });
  assert.equal((await check()).data.result, 'verified');
  assert.equal(attempts, 3);
});

test('checking while statistics stay at 202, then a poll succeeds', async () => {
  let attempts = 0;
  github({ stats: () => (attempts++, json({}, 202)) });
  const started = Date.now();
  assert.deepEqual((await check()).data, { result: 'checking', retry_after: 10 });
  assert.equal(attempts, 4);
  assert.ok(Date.now() - started >= 3_400, 'retries back off');

  github();
  assert.equal((await check()).data.result, 'verified');
  // Only the unfinished statistics are requested again.
  assert.deepEqual(calls.map((c) => new URL(c.url).pathname), ['/repos/Acme/Rocket/stats/contributors']);
});

test('results are cached per repository for 10 minutes', async () => {
  await check();
  const first = calls.length;
  signIn();
  await check('github.com/ACME/ROCKET');
  assert.equal(calls.length, first, 'same repository and login served from cache');

  signIn('teammate');
  await check();
  assert.equal(calls.length, first + 1, 'another login only needs its own commit count');

  const real = Date.now();
  const clock = mock.method(Date, 'now', () => real + 10 * 60_000 + 1_000);
  await check();
  assert.ok(calls.length > first + 1, 'expired entries are fetched again');
  clock.mock.restore();
});

test('429 from the per-account limit, separate for each account', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await check()).status, 200);
  const blocked = await check();
  assert.equal(blocked.status, 429);
  assert.equal(blocked.error.code, 'rate_limited');
  signIn();
  assert.equal((await check()).status, 200);
});

test('GitHub failures become clean errors that are not cached', async () => {
  const cases: [Fake, number, string][] = [
    [{ repo: () => json({ message: SECRETS.GITHUB_TOKEN }, 500) }, 502, 'github_unavailable'],
    [{ repo: () => json({ message: 'Bad credentials' }, 401) }, 503, 'service_unavailable'],
    [{ repo: () => json({ unexpected: true }) }, 502, 'github_unavailable'],
    [{ repo: () => { throw new Error(`socket ${SECRETS.GITHUB_TOKEN}`); } }, 502, 'github_unavailable'],
    [{ stats: () => json({}, 500) }, 502, 'github_unavailable'],
  ];
  for (const [fake, status, code] of cases) {
    clearRepoCache();
    signIn();
    github(fake);
    const res = await check();
    assert.equal(res.status, status);
    assert.equal(res.error.code, code);
  }
  github();
  assert.equal((await check()).data.result, 'verified');
});

test('503 when GITHUB_TOKEN is not set', async () => {
  // getEnv caches, so mutate the cached object.
  const { getEnv } = await import('@/lib/env');
  const env = getEnv();
  const token = env.GITHUB_TOKEN;
  env.GITHUB_TOKEN = undefined;
  assert.equal((await check()).status, 503);
  assert.equal(calls.length, 0);
  env.GITHUB_TOKEN = token;
});
