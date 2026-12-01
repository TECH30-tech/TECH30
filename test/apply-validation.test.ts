import assert from 'node:assert/strict';
import test from 'node:test';
import { draftSchema, submitSchema } from '@/lib/validations/apply';

const text = (n: number, char = 'a') => char.repeat(n);
const full = { repo_url: 'github.com/acme/rocket', live_project_url: 'https://project.example', parts: text(150), hardest_problem: text(400) };

test('submit accepts 150 to 400 characters', () => {
  assert.ok(submitSchema.safeParse(full).success);
  for (const field of ['parts', 'hardest_problem']) {
    for (const [n, ok] of [[0, false], [149, false], [150, true], [400, true], [401, false]] as const) {
      assert.equal(submitSchema.safeParse({ ...full, [field]: text(n) }).success, ok, `${field} ${n}`);
    }
  }
});

test('submit requires every field', () => {
  for (const field of ['repo_url', 'parts', 'hardest_problem']) {
    for (const value of [undefined, null, '']) {
      assert.equal(submitSchema.safeParse({ ...full, [field]: value }).success, false, `${field} ${value}`);
    }
  }
});

test('drafts may be short or empty but never longer than 400', () => {
  assert.ok(draftSchema.safeParse({}).success);
  assert.ok(draftSchema.safeParse({ parts: 'x', hardest_problem: '', repo_url: null }).success);
  assert.ok(draftSchema.safeParse({ parts: text(400) }).success);
  assert.equal(draftSchema.safeParse({ parts: text(401) }).success, false);
  assert.equal(draftSchema.safeParse({ hardest_problem: text(401) }).success, false);
});

test('live project link is optional and must be an HTTPS URL when provided', () => {
  assert.ok(submitSchema.safeParse({ ...full, live_project_url: undefined }).success);
  assert.ok(draftSchema.safeParse({ live_project_url: '' }).success);
  for (const live_project_url of ['not a url', 'http://project.example', 'javascript:alert(1)']) {
    assert.equal(submitSchema.safeParse({ ...full, live_project_url }).success, false);
    assert.equal(draftSchema.safeParse({ live_project_url }).success, false);
  }
});

test('characters are counted as code points, without padding, with LF line ends', () => {
  assert.ok(submitSchema.safeParse({ ...full, parts: text(400, '🚀') }).success);
  assert.equal(submitSchema.safeParse({ ...full, parts: text(401, '🚀') }).success, false);
  assert.equal(submitSchema.safeParse({ ...full, parts: text(75, '🚀') }).success, false);
  assert.equal(submitSchema.safeParse({ ...full, parts: `${' '.repeat(200)}short\n\n` }).success, false);
  assert.equal(submitSchema.parse({ ...full, parts: `  ${text(400)}  ` }).parts.length, 400);
  assert.ok(submitSchema.safeParse({ ...full, parts: 'a\r\n'.repeat(200).trimEnd() }).success);
});

test('rejects text the database cannot store, and bad repository URLs', () => {
  for (const parts of [`${text(200)}\u0000`, `${text(200)}\uD800`]) {
    assert.equal(submitSchema.safeParse({ ...full, parts }).success, false);
    assert.equal(draftSchema.safeParse({ parts }).success, false);
  }
  for (const repo_url of ['https://evil.test/a/b', 'github.com/a', 7]) {
    assert.equal(draftSchema.safeParse({ repo_url }).success, false, String(repo_url));
  }
});

test('missing keys stay missing, blanks clear, unknown keys are dropped', () => {
  assert.deepEqual(draftSchema.parse({ parts: '   ' }), { parts: null });
  assert.deepEqual(
    draftSchema.parse({ status: 'submitted', cycle: 9, github_login: 'x', repo_snapshot: {}, user_id: 'y' }),
    {},
  );
  assert.deepEqual(Object.keys(submitSchema.parse({ ...full, stats: {}, commit_share: 1 })).sort(), [
    'hardest_problem',
    'live_project_url',
    'parts',
    'repo_url',
  ]);
});

test('a draft version is an ISO timestamp, null, or missing', () => {
  assert.equal(draftSchema.parse({ version: '2026-12-02T10:00:00.123Z' }).version, '2026-12-02T10:00:00.123Z');
  assert.equal(draftSchema.parse({ version: '2026-12-02T15:30:00.123+05:30' }).version, '2026-12-02T15:30:00.123+05:30');
  assert.equal(draftSchema.parse({ version: null }).version, null);
  assert.equal('version' in draftSchema.parse({}), false);
  for (const version of ['yesterday', 1733130000000, '2026-12-02']) {
    assert.equal(draftSchema.safeParse({ version }).success, false, String(version));
  }
});
