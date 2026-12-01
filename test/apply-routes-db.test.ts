// /apply draft and submit routes against a LOCAL Supabase database, so RLS and
// the unique constraints are real. Session and GitHub are faked.
// Skipped unless APPLY_TEST_DATABASE_URL is set.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { after, before, beforeEach, describe } from 'node:test';
import { NextRequest } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { calls, mockFetch, ORIGIN, SECRETS, session } from './route-harness';
import { clearRepoCache } from '@/lib/github/repo-check';

const url = process.env.APPLY_TEST_DATABASE_URL;
if (url && !['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) {
  throw new Error('APPLY_TEST_DATABASE_URL must point at a local database');
}

const CYCLE = 4242;
const inOneDay = () => new Date(Date.now() + 86_400_000);
const text = (n: number) => 'a'.repeat(n);
const form = () => ({ repo_url: 'github.com/acme/rocket', parts: text(200), hardest_problem: text(300) });

describe('apply routes', { skip: url ? false : 'APPLY_TEST_DATABASE_URL not set' }, () => {
  // Replaces the harness's fake database before any route loads lib/prisma.
  const db = url ? new PrismaClient({ datasourceUrl: url }) : (null as unknown as PrismaClient);
  (globalThis as unknown as { __prismaClient: unknown }).__prismaClient = db;

  const created: string[] = [];
  let previousConfig: { cycle: number; deadline: Date } | null = null;

  async function setConfig(deadline: Date, cycle = CYCLE) {
    await db.applyConfig.upsert({ where: { id: true }, update: { cycle, deadline }, create: { cycle, deadline } });
  }

  /** A signed-in account with a linked GitHub login (or none). */
  async function account(
    githubLogin: string | null = `gh-${randomUUID().slice(0, 18)}`,
    githubId: string | null = githubLogin && `id-${githubLogin}`,
  ) {
    const id = randomUUID();
    await db.profile.create({ data: { id, email: `${id}@test.local`, githubLogin, githubId } });
    created.push(id);
    session.user = { id, email: `${id}@test.local` };
    return { id, githubLogin, use: () => (session.user = { id, email: `${id}@test.local` }) };
  }

  interface Fake {
    repo?: () => Response;
    mine?: () => Response;
    stats?: () => Response;
  }
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  function github(fake: Fake = {}) {
    mockFetch((u) => {
      if (u.pathname.endsWith('/stats/contributors')) return (fake.stats ?? (() => json([{ total: 3, author: { login: 'someone' } }])))();
      if (u.pathname.endsWith('/languages')) return json({ TypeScript: 10 });
      if (u.pathname.endsWith('/commits')) {
        return u.searchParams.has('author') ? (fake.mine ?? (() => json([{}])))() : json([{}]);
      }
      return (fake.repo ?? (() => json({ full_name: 'Acme/Rocket', private: false, fork: false, pushed_at: null })))();
    });
  }

  async function call(method: 'GET' | 'PUT' | 'POST', path: 'draft' | 'submit', body?: unknown, headers: Record<string, string> = {}) {
    const routes = path === 'draft' ? await import('@/app/api/apply/draft/route') : await import('@/app/api/apply/submit/route');
    const handler = (routes as Record<string, (r: NextRequest) => Promise<Response>>)[method];
    const response = await handler(
      new NextRequest(`${ORIGIN}/api/apply/${path}`, {
        method,
        headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-real-ip': randomUUID(), ...headers },
        body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      }),
    );
    const raw = await response.text();
    for (const secret of Object.values(SECRETS)) assert.ok(!raw.includes(secret), 'secret in response');
    const parsed = JSON.parse(raw);
    return { status: response.status, data: parsed.data, error: parsed.error };
  }
  const put = (body: unknown) => call('PUT', 'draft', body);
  const submit = (body: unknown = form()) => call('POST', 'submit', body);
  const get = () => call('GET', 'draft');
  const rowOf = (userId: string) => db.submission.findUnique({ where: { userId_cycle: { userId, cycle: CYCLE } } });

  before(async () => {
    previousConfig = await db.applyConfig.findUnique({ where: { id: true } });
  });
  beforeEach(async () => {
    clearRepoCache();
    github();
    await setConfig(inOneDay());
  });
  after(async () => {
    await db.profile.deleteMany({ where: { id: { in: created } } });
    if (previousConfig) await setConfig(previousConfig.deadline, previousConfig.cycle);
    else await db.applyConfig.deleteMany();
    await db.$disconnect();
  });

  test('401 when logged out and 403 cross-origin', async () => {
    session.user = null;
    for (const [method, path] of [['GET', 'draft'], ['PUT', 'draft'], ['POST', 'submit']] as const) {
      assert.equal((await call(method, path, method === 'GET' ? undefined : form())).status, 401);
    }
    const a = await account();
    assert.equal((await call('PUT', 'draft', form(), { origin: 'https://evil.test' })).status, 403);
    assert.equal((await call('POST', 'submit', form(), { origin: 'https://evil.test' })).status, 403);
    assert.equal(await rowOf(a.id), null);
  });

  test('empty state, then a draft that is created and updated', async () => {
    const a = await account();
    const empty = await get();
    assert.equal(empty.status, 200);
    assert.deepEqual([empty.data.open, empty.data.cycle, empty.data.submission], [true, CYCLE, null]);

    const first = await put({ parts: 'short', repo_url: 'https://github.com/acme/rocket.git' });
    assert.equal(first.status, 200);
    assert.equal(first.data.submission.status, 'draft');
    assert.equal(first.data.submission.submission_id, null);
    assert.equal(first.data.submission.repo_url, 'https://github.com/acme/rocket');

    // Missing keys are kept, blanks clear.
    await put({ hardest_problem: 'hard' });
    const third = await put({ repo_url: '' });
    assert.deepEqual(
      [third.data.submission.parts, third.data.submission.hardest_problem, third.data.submission.repo_url],
      ['short', 'hard', null],
    );
    assert.deepEqual((await get()).data.submission, third.data.submission);
    assert.equal(await db.submission.count({ where: { userId: a.id } }), 1);
  });

  test('a draft save is refused when the stored draft is newer than the version sent (SB-30)', async () => {
    const a = await account();
    // null: the page loaded no draft. It may create one.
    const first = await put({ parts: 'A', version: null });
    assert.equal(first.status, 200);
    const loaded = first.data.submission.updated_at;

    // The version just returned is accepted, although the column keeps microseconds.
    const second = await put({ parts: 'B', version: loaded });
    assert.equal(second.status, 200);
    assert.ok(second.data.submission.updated_at > loaded);

    // A page still on the first version, or one that loaded no draft, is refused.
    for (const version of [loaded, null]) {
      const stale = await put({ parts: 'stale', version });
      assert.equal(stale.status, 409, String(version));
      assert.equal(stale.error.code, 'draft_changed');
    }
    assert.equal((await rowOf(a.id))?.parts, 'B');

    // No version: no check, as before.
    assert.equal((await put({ parts: 'C' })).data.submission.parts, 'C');
    assert.equal((await put({ parts: 'D', version: 'yesterday' })).status, 422);
  });

  test('a submitted row is refused as submitted, whatever version is sent', async () => {
    const a = await account();
    const loaded = (await put({ parts: 'A' })).data.submission.updated_at;
    await submit();
    for (const version of [loaded, null, new Date(Date.now() + 86_400_000).toISOString()]) {
      assert.equal((await put({ parts: 'late', version })).error.code, 'already_submitted', String(version));
    }
    assert.equal((await rowOf(a.id))?.status, 'submitted');
  });

  test("an account never sees another account's row", async () => {
    await account();
    await put({ parts: 'private to A' });
    await account();
    assert.equal((await get()).data.submission, null);
  });

  test('lengths are enforced', async () => {
    const a = await account();
    assert.equal((await put({ parts: text(401) })).status, 422);
    assert.equal(await rowOf(a.id), null);
    assert.equal((await put({ parts: text(400) })).status, 200);
    for (const bad of [{ parts: text(149) }, { parts: text(401) }, { hardest_problem: text(149) }, { repo_url: '' }]) {
      a.use();
      const fresh = await account();
      assert.equal((await submit({ ...form(), ...bad })).status, 422, JSON.stringify(bad).slice(0, 40));
      assert.equal(await rowOf(fresh.id), null);
    }
    assert.equal(calls.length, 0);
    await account();
    assert.equal((await submit({ ...form(), parts: text(150), hardest_problem: text(400) })).status, 200);
  });

  test('the request body is capped', async () => {
    const a = await account();
    const huge = JSON.stringify({ ...form(), padding: 'x'.repeat(17 * 1024) });
    assert.equal((await put(huge)).status, 413);
    assert.equal((await submit(huge)).status, 413);
    // A declared length that lies is still caught while reading.
    assert.equal((await call('PUT', 'draft', huge, { 'content-length': '10' })).status, 413);
    assert.equal((await call('PUT', 'draft', '{"a":', {})).status, 400);
    assert.equal(await rowOf(a.id), null);
    assert.equal(calls.length, 0);
  });

  test('a verified submit stores server data and returns an id derived from the row', async () => {
    const a = await account();
    const res = await submit();
    assert.equal(res.status, 200);
    const row = (await rowOf(a.id))!;
    assert.equal(row.status, 'submitted');
    assert.equal(row.githubLogin, a.githubLogin);
    assert.deepEqual([row.repoOwner, row.repoName], ['Acme', 'Rocket']);
    assert.ok(row.submittedAt && Math.abs(Date.now() - row.submittedAt.getTime()) < 60_000);
    assert.equal(res.data.submission.submission_id, `T30-SUB-${row.id.slice(0, 8).toUpperCase()}`);
    assert.equal((await get()).data.submission.submission_id, res.data.submission.submission_id);
  });

  test('spoofed stats and server fields are ignored', async () => {
    const a = await account();
    const spoof = {
      id: randomUUID(),
      submission_id: 'T30-SUB-FFFFFFFF',
      user_id: randomUUID(),
      cycle: 1,
      status: 'submitted',
      submitted_at: '2000-01-01T00:00:00Z',
      github_login: 'torvalds',
      repo_owner: 'torvalds',
      repo_snapshot: { stats: { commit_share: 1, account_commits: 99999 } },
      stats: { commit_share: 1, total_commits: 99999 },
      result: 'verified',
    };
    const drafted = await put({ ...form(), ...spoof });
    assert.equal(drafted.data.submission.status, 'draft');
    assert.equal(drafted.data.submission.repo_snapshot, null);
    assert.equal(drafted.data.submission.cycle, CYCLE);

    const res = await submit({ ...form(), ...spoof });
    assert.equal(res.status, 200);
    const row = (await rowOf(a.id))!;
    assert.notEqual(row.id, spoof.id);
    assert.equal(row.githubLogin, a.githubLogin);
    assert.equal(row.repoOwner, 'Acme');
    assert.notEqual(res.data.submission.submission_id, spoof.submission_id);
    const snapshot = row.repoSnapshot as { github_login: string; stats: Record<string, unknown> };
    assert.equal(snapshot.github_login, a.githubLogin);
    assert.deepEqual(
      [snapshot.stats.total_commits, snapshot.stats.account_commits, snapshot.stats.commit_share],
      [1, 1, 1],
    );
    assert.equal(await db.submission.count({ where: { userId: spoof.user_id } }), 0);
  });

  test('submit asks GitHub again instead of trusting the cache', async () => {
    await account();
    const { POST } = await import('@/app/api/apply/repo-check/route');
    await POST(new NextRequest(`${ORIGIN}/api/apply/repo-check`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN },
      body: JSON.stringify({ repo_url: 'github.com/acme/rocket' }),
    }));
    github({ repo: () => json({ full_name: 'Acme/Rocket', private: true, fork: false, pushed_at: null }) });
    const res = await submit();
    assert.equal(res.error.code, 'repo_private');
  });

  test('a second submit is refused, and the row can no longer be edited', async () => {
    const a = await account();
    const first = await submit();
    const row = await rowOf(a.id);
    github();
    const second = await submit({ ...form(), parts: text(222) });
    assert.equal(second.status, 409);
    assert.equal(second.error.code, 'already_submitted');
    assert.equal(calls.length, 0, 'no GitHub calls for a repeat');
    const edit = await put({ parts: 'changed afterwards' });
    assert.equal(edit.status, 409);
    assert.equal(edit.error.code, 'already_submitted');
    assert.deepEqual(await rowOf(a.id), row);
    assert.equal(first.status, 200);
  });

  test('two submits at the same moment produce one submission', async () => {
    const a = await account();
    const results = await Promise.all([submit(), submit()]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    assert.equal(await db.submission.count({ where: { userId: a.id } }), 1);
  });

  test('the same GitHub login on another account is refused', async () => {
    const login = `shared-${randomUUID().slice(0, 12)}`;
    await account(login);
    assert.equal((await submit()).status, 200);
    const b = await account(login);
    const res = await submit();
    assert.equal(res.status, 409);
    assert.equal(res.error.code, 'github_already_used');
    const row = (await rowOf(b.id))!;
    assert.deepEqual([row.status, row.githubLogin, row.githubId, row.repoSnapshot], ['draft', null, null, null]);
  });

  test('the same GitHub account is refused after a rename', async () => {
    const githubId = randomUUID();
    await account(`before-${githubId.slice(0, 8)}`, githubId);
    assert.equal((await submit()).status, 200);
    const b = await account(`after-${githubId.slice(0, 8)}`, githubId);
    assert.equal((await submit()).error.code, 'github_already_used');
    assert.equal((await rowOf(b.id))!.status, 'draft');
  });

  test('a link without the account id cannot submit', async () => {
    await account(`old-${randomUUID().slice(0, 8)}`, null);
    assert.equal((await submit()).error.code, 'github_not_linked');
    assert.equal(calls.length, 0);
  });

  test('repo checks and submits share an hourly GitHub budget', async () => {
    const a = await account();
    const { limitGitHubUse } = await import('@/lib/apply/submissions');
    for (let i = 0; i < 30; i++) limitGitHubUse(a.id);
    assert.equal((await submit()).status, 429);
    assert.equal(calls.length, 0);
  });

  test('a new cycle from config allows a new submission', async () => {
    const a = await account();
    assert.equal((await submit()).status, 200);
    await setConfig(inOneDay(), CYCLE + 1);
    const state = await get();
    assert.deepEqual([state.data.cycle, state.data.submission], [CYCLE + 1, null]);
    assert.equal((await submit()).status, 200);
    assert.equal(await db.submission.count({ where: { userId: a.id } }), 2);
  });

  test('link, contribution and repository failures leave a draft', async () => {
    const cases: [string | null, Fake, number, string][] = [
      [null, {}, 403, 'github_not_linked'],
      ['x', { repo: () => json({}, 404) }, 422, 'repo_not_found'],
      ['x', { mine: () => json([]) }, 422, 'not_contributor'],
      ['x', { repo: () => json({}, 429) }, 503, 'github_rate_limited'],
      ['x', { repo: () => json({}, 500) }, 502, 'github_unavailable'],
      ['x', { stats: () => json({}, 202) }, 503, 'repo_checking'],
    ];
    for (const [login, fake, status, code] of cases) {
      clearRepoCache();
      github(fake);
      const a = await account(login && `${login}-${randomUUID().slice(0, 12)}`);
      const res = await submit();
      assert.deepEqual([res.status, res.error.code], [status, code]);
      const row = (await rowOf(a.id))!;
      assert.deepEqual([row.status, row.parts, row.submittedAt], ['draft', form().parts, null], code);
    }
  });

  test('after the deadline RLS refuses writes, and the account still reads its row', async () => {
    const a = await account();
    await put({ parts: 'in time' });
    await setConfig(new Date(Date.now() - 1_000));
    assert.equal((await put({ parts: 'late' })).error.code, 'applications_closed');
    const res = await submit();
    assert.deepEqual([res.status, res.error.code], [403, 'applications_closed']);
    assert.equal(calls.length, 0);
    assert.equal((await rowOf(a.id))!.parts, 'in time');
    const state = await get();
    assert.deepEqual([state.data.open, state.data.submission.parts, state.data.submission.status], [false, 'in time', 'draft']);

    await account();
    assert.equal((await put({ parts: 'new and late' })).status, 403);
    assert.equal((await get()).data.submission, null);
  });

  test('a submitted row is still readable after the deadline', async () => {
    await account();
    const done = await submit();
    await setConfig(new Date(Date.now() - 1_000));
    const state = await get();
    assert.deepEqual(
      [state.data.open, state.data.submission.status, state.data.submission.submission_id],
      [false, 'submitted', done.data.submission.submission_id],
    );
  });

  test('the deadline and cycle come from apply_config alone', async () => {
    await account();
    const deadline = new Date(Date.now() + 3_600_000);
    await setConfig(deadline);
    const state = await get();
    assert.deepEqual([state.data.open, state.data.cycle, state.data.deadline], [true, CYCLE, deadline.toISOString()]);
    assert.equal((await submit()).status, 200);
  });

  test('a deadline that passes during the GitHub check is refused by RLS', async () => {
    const a = await account();
    // The mock cannot await, so change the deadline while the check is retrying.
    let first = true;
    github({
      stats: () => {
        if (!first) return json([]);
        first = false;
        void setConfig(new Date(Date.now() - 1_000));
        return json({}, 202);
      },
    });
    assert.equal((await submit()).status, 403);
    assert.equal((await rowOf(a.id))!.status, 'draft');
  });

  test('closed without a config row', async () => {
    await account();
    await db.applyConfig.deleteMany();
    assert.equal((await put({ parts: 'x' })).status, 403);
    assert.equal((await submit()).status, 403);
    assert.deepEqual((await get()).data, { open: false, cycle: null, deadline: null, submission: null });
  });

  test('the snapshot records the repository owner and whether it is a fork', async () => {
    for (const fork of [true, false]) {
      clearRepoCache();
      github({ repo: () => json({ full_name: 'Acme/Rocket', private: false, fork, pushed_at: null }) });
      const a = await account();
      const res = await submit();
      assert.equal(res.status, 200, 'a fork is not blocked');
      const snapshot = (await rowOf(a.id))!.repoSnapshot as { repo_owner: string; is_fork: boolean };
      assert.deepEqual([snapshot.repo_owner, snapshot.is_fork], ['Acme', fork]);
      assert.equal(res.data.submission.repo_snapshot.is_fork, fork);
    }
  });

  test('draft saves and submits are limited per account', async () => {
    await account();
    for (let i = 0; i < 10; i++) assert.equal((await put({ parts: 'x' })).status, 200);
    assert.equal((await put({ parts: 'x' })).status, 429);
    await account();
    for (let i = 0; i < 3; i++) await submit({});
    assert.equal((await submit({})).status, 429);
  });
});
