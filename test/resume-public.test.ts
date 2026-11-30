// Who gets resume_url: runs the real public pages, the members list and the
// leaderboard against a fake database that applies `where.status` and `select`.
import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextRequest } from 'next/server';
import { ORIGIN, session } from './route-harness';

type Row = Record<string, unknown> & { id: string; memberId: string; status: string; resumeUrl: string | null };
type Args = { where?: Record<string, unknown>; select?: Record<string, boolean> };

const person = (status: string, n: number, resumeUrl: string | null): Row => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  memberId: `T30-TEST-000${n}`,
  status,
  resumeUrl,
  name: `Person ${n}`,
  email: `p${n}@test.local`,
  headline: null,
  bio: null,
  branch: 'CSE',
  year: 3,
  role: 'WEB DEV',
  links: [],
  interests: [],
  customSigil: [],
  avatarUrl: null,
  cohort: null,
  isAdmin: false,
  isOwner: false,
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
  memberships: [],
});

const MEMBER = person('member', 1, 'https://resume.test/member');
const PROBATIONARY = person('probationary', 2, 'https://resume.test/probationary');
const PENDING = person('pending', 3, 'https://resume.test/pending');
const NO_RESUME = person('member', 4, null);
const rows = [MEMBER, PROBATIONARY, PENDING, NO_RESUME];

/** Every profile row any query handed back, as the caller saw it. */
let returned: { status: string; data: Record<string, unknown> }[] = [];

function matches(row: Row, where: Record<string, unknown> = {}) {
  return (['id', 'memberId', 'status'] as const).every((key) => {
    const want = where[key] as string | { in: string[] } | undefined;
    if (want === undefined) return true;
    return typeof want === 'string' ? row[key] === want : want.in.includes(row[key]);
  });
}

function shape(row: Row, select?: Record<string, boolean>) {
  const data = select ? Object.fromEntries(Object.keys(select).map((key) => [key, row[key]])) : { ...row };
  returned.push({ status: row.status, data });
  return data;
}

const find = async ({ where, select }: Args) => rows.filter((r) => matches(r, where)).map((r) => shape(r, select));
const first = async (args: Args) => {
  const row = rows.find((r) => matches(r, args.where));
  return row ? shape(row, args.select) : null;
};

(globalThis as unknown as { __prismaClient: unknown }).__prismaClient = {
  profile: {
    findMany: find,
    findFirst: first,
    findUnique: first,
    count: async ({ where }: Args) => rows.filter((r) => matches(r, where)).length,
  },
  activityLog: {
    // Includes the pending account, so only the profile query can drop it.
    groupBy: async () => rows.map((r) => ({ userId: r.id, _sum: { points: 5 } })),
    aggregate: async () => ({ _sum: { points: 5 } }),
  },
};

const cacheModule = require.resolve('next/cache');
require.cache[cacheModule] = {
  id: cacheModule,
  filename: cacheModule,
  loaded: true,
  exports: { revalidateTag: () => {}, unstable_cache: (fn: unknown) => fn },
} as unknown as NodeJS.Module;

const params = (row: Row) => ({ params: Promise.resolve({ id: row.memberId }) });
const request = (path: string) =>
  new NextRequest(ORIGIN + path, { headers: { 'x-real-ip': crypto.randomUUID() } });

beforeEach(() => {
  returned = [];
  session.user = null;
});

/** No resume value in the output, and no query result carried the column. */
function assertNoResume(output: unknown) {
  assert.ok(returned.length > 0, 'no profile query ran');
  // Element trees hold component modules that refer to themselves.
  const seen = new WeakSet();
  const text = JSON.stringify(output, (_, value) => {
    if (typeof value !== 'object' || value === null) return value;
    if (seen.has(value)) return undefined;
    seen.add(value);
    return value;
  });
  assert.ok(!text.includes('resume.test'), 'resume link in output');
  for (const { data } of returned) assert.ok(!('resumeUrl' in data), 'query returned resume_url');
}

test('members list never queries resume_url, filtered or not', async () => {
  const { default: MembersPage } = await import('@/app/members/page');
  for (const searchParams of [{}, { q: 'Person' }]) {
    returned = [];
    assertNoResume(await MembersPage({ searchParams: Promise.resolve(searchParams) }));
  }
});

test('leaderboard page and API never query resume_url', async () => {
  const { default: LeaderboardPage } = await import('@/app/leaderboard/page');
  assertNoResume(await LeaderboardPage({ searchParams: Promise.resolve({}) }));

  returned = [];
  const { GET } = await import('@/app/api/leaderboard/route');
  assertNoResume(await (await GET(request('/api/leaderboard'))).json());
});

test('social preview image never queries resume_url', async () => {
  const { default: Image } = await import('@/app/v/[id]/opengraph-image');
  for (const row of rows) await Image(params(row));
  assertNoResume(null);
});

test('membership API never returns resume_url, and never loads a pending row', async () => {
  const { GET } = await import('@/app/api/membership/[id]/route');
  for (const row of rows) {
    const response = await GET(request(`/api/membership/${row.memberId}`), params(row));
    assert.equal(response.status, row === PENDING ? 404 : 200);
    assert.ok(!(await response.text()).includes('resume'));
  }
  assert.ok(returned.every((r) => r.status !== 'pending'));
});

test('public profile shows the link for member and probationary only', async () => {
  const page = await import('@/app/v/[id]/page');
  for (const row of [MEMBER, PROBATIONARY]) {
    const output = renderToStaticMarkup(await page.default(params(row)));
    assert.ok(output.includes(`href="${row.resumeUrl}"`));
    assert.match(output, /rel="noopener noreferrer nofollow"/);
    assert.ok(!JSON.stringify(await page.generateMetadata(params(row))).includes('resume.test'));
  }

  returned = [];
  await assert.rejects(page.default(params(PENDING)));
  assert.ok(!JSON.stringify(await page.generateMetadata(params(PENDING))).includes('resume.test'));
  assert.equal(returned.length, 0, 'a pending profile was loaded');
});

test('profile reads still work when resume_url is NULL', async () => {
  const page = await import('@/app/v/[id]/page');
  const output = renderToStaticMarkup(await page.default(params(NO_RESUME)));
  assert.ok(output.includes('PERSON 4'));
  assert.ok(!output.includes('t30-resume'));

  session.user = { id: NO_RESUME.id, email: 'p4@test.local' };
  const { GET } = await import('@/app/api/profile/route');
  const response = await GET(request('/api/profile'));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).data.profile.resume_url, null);
});

test('membership API response: no resume_url for any member status', async () => {
  const { GET } = await import('@/app/api/membership/[id]/route');
  for (const row of [MEMBER, PROBATIONARY]) {
    const response = await GET(request(`/api/membership/${row.memberId}`), params(row));
    assert.equal(response.status, 200);
    const { data } = await response.json();
    assert.deepEqual(Object.keys(data).sort(), [
      'avatar_url', 'branch', 'communities', 'interests', 'issued_at', 'membership_id', 'name', 'year',
    ]);
    assert.ok(!JSON.stringify(data).includes(row.resumeUrl!));
  }
  const pending = await GET(request(`/api/membership/${PENDING.memberId}`), params(PENDING));
  assert.equal(pending.status, 404);
  assert.equal((await pending.json()).data, null);
});
