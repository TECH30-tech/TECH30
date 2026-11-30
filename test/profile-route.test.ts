// The real PATCH /api/profile handler, with a fake session and database.
import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';
import { ORIGIN, signIn } from './route-harness';

const writes: { bio?: string | null; resumeUrl?: string | null }[] = [];

// Replaces the harness's fake database before the route loads lib/prisma.
(globalThis as unknown as { __prismaClient: unknown }).__prismaClient = {
  profile: {
    update: async ({ data }: { data: { bio?: string | null; resumeUrl?: string | null } }) => {
      writes.push(data);
      return { ...data, interests: [], links: [], customSigil: [], createdAt: new Date(), updatedAt: new Date() };
    },
  },
};

// revalidateTag only works inside a running Next server.
const cacheModule = require.resolve('next/cache');
require.cache[cacheModule] = {
  id: cacheModule,
  filename: cacheModule,
  loaded: true,
  exports: { revalidateTag: () => {} },
} as unknown as NodeJS.Module;

async function patch(body: Record<string, unknown>) {
  const { PATCH } = await import('@/app/api/profile/route');
  signIn();
  writes.length = 0;
  const response = await PATCH(
    new NextRequest(`${ORIGIN}/api/profile`, {
      method: 'PATCH',
      // A fresh address each time keeps the per-IP limit out of these tests.
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-real-ip': crypto.randomUUID() },
      body: JSON.stringify(body),
    })
  );
  return { status: response.status, ...(await response.json()) };
}

test('PATCH /api/profile rejects a 601-character summary without writing', async (t) => {
  const res = await patch({ bio: 'a'.repeat(601) });
  t.diagnostic(`status ${res.status}`);
  assert.equal(res.status, 422);
  assert.equal(res.error.code, 'validation_error');
  assert.equal(res.error.message, 'Professional summary must be 600 characters or fewer');
  assert.equal(writes.length, 0);
});

test('PATCH /api/profile saves a 600-character summary', async (t) => {
  const res = await patch({ bio: 'a'.repeat(600) });
  t.diagnostic(`status ${res.status}`);
  assert.equal(res.status, 200);
  assert.equal(writes[0].bio, 'a'.repeat(600));
  assert.equal(res.data.bio, 'a'.repeat(600));
});

test('PATCH /api/profile trims whitespace before applying the limit', async (t) => {
  const res = await patch({ bio: `  \n${'a'.repeat(600)}\n  ` });
  t.diagnostic(`status ${res.status}`);
  assert.equal(res.status, 200);
  assert.equal(writes[0].bio, 'a'.repeat(600));
});

const link = (length: number) => `https://example.com/${'a'.repeat(length - 'https://example.com/'.length)}`;

for (const url of ['https://drive.google.com/file/d/abc/view?usp=sharing', 'HTTPS://www.notion.so/me', link(300)]) {
  test(`PATCH /api/profile accepts the resume link ${url.slice(0, 40)} (${url.length})`, async () => {
    const res = await patch({ resume_url: url });
    assert.equal(res.status, 200);
    assert.equal(writes[0].resumeUrl, url);
    assert.equal(res.data.resume_url, url);
  });
}

const rejected: [string, string][] = [
  ['http', 'http://example.com/cv'],
  ['javascript:', 'javascript:alert(1)'],
  ['data:', 'data:text/html,<script>alert(1)</script>'],
  ['file:', 'file:///etc/passwd'],
  ['another scheme', 'ftp://example.com/cv'],
  ['301 characters', link(301)],
  ['no hostname', 'https://'],
  ['an empty hostname before a path', 'https:///cv.pdf'],
  ['only a port', 'https://:443/cv'],
  ['a newline inside', 'https://exa\nmple.com/cv'],
  ['no scheme', 'drive.google.com/cv'],
];

for (const [name, url] of rejected) {
  test(`PATCH /api/profile rejects a resume link with ${name}`, async () => {
    const res = await patch({ resume_url: url });
    assert.equal(res.status, 422);
    assert.equal(res.error.code, 'validation_error');
    assert.equal(writes.length, 0);
  });
}

test('PATCH /api/profile trims a resume link before the 300 limit', async () => {
  const res = await patch({ resume_url: `  \n${link(300)}\t ` });
  assert.equal(res.status, 200);
  assert.equal(writes[0].resumeUrl, link(300));
});

for (const empty of ['', '   ', null]) {
  test(`PATCH /api/profile clears the resume link with ${JSON.stringify(empty)}`, async () => {
    const res = await patch({ resume_url: empty });
    assert.equal(res.status, 200);
    assert.equal(writes[0].resumeUrl, null);
  });
}

test('PATCH /api/profile leaves the resume link alone when it is not sent', async () => {
  const res = await patch({ bio: 'x' });
  assert.equal(res.status, 200);
  assert.equal('resumeUrl' in writes[0], false);
});
