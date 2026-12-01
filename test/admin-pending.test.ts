// Pending admins lose their powers; the status route clears isAdmin on removal.
import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';
import { ORIGIN, signIn } from './route-harness';

// guards loads lib/prisma, so it is imported after the fake database below.
const cases = [
  ['owner', { isAdmin: false, isOwner: true, status: 'pending' }, true],
  ['admin member', { isAdmin: true, isOwner: false, status: 'member' }, true],
  ['admin probationary', { isAdmin: true, isOwner: false, status: 'probationary' }, true],
  ['admin pending', { isAdmin: true, isOwner: false, status: 'pending' }, false],
  ['non-admin member', { isAdmin: false, isOwner: false, status: 'member' }, false],
  ['null', null, false],
] as const;

for (const [name, profile, expected] of cases) {
  test(`isActiveAdmin: ${name}`, async () => {
    const { isActiveAdmin } = await import('@/lib/guards');
    assert.equal(isActiveAdmin(profile), expected);
  });
}

const TARGET = '11111111-1111-4111-8111-111111111111';
const writes: Record<string, unknown>[] = [];

(globalThis as unknown as { __prismaClient: unknown }).__prismaClient = {
  profile: {
    findUnique: async ({ where }: { where: { id: string } }) =>
      where.id === TARGET
        ? { id: TARGET, isOwner: false }
        : { id: where.id, isAdmin: true, isOwner: false, status: 'member' },
    update: async ({ data }: { data: Record<string, unknown> }) => {
      writes.push(data);
      return { id: TARGET, name: 'T', email: 't@x.test', memberId: null, status: data.status };
    },
  },
};

const cacheModule = require.resolve('next/cache');
require.cache[cacheModule] = {
  id: cacheModule,
  filename: cacheModule,
  loaded: true,
  exports: { revalidateTag: () => {} },
} as unknown as NodeJS.Module;

async function move(status: string) {
  const { PATCH } = await import('@/app/api/admin/members/[id]/route');
  signIn();
  writes.length = 0;
  const res = await PATCH(
    new NextRequest(`${ORIGIN}/api/admin/members/${TARGET}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-real-ip': crypto.randomUUID() },
      body: JSON.stringify({ status }),
    }),
    { params: Promise.resolve({ id: TARGET }) }
  );
  assert.equal(res.status, 200);
  return writes[0];
}

test('moving to pending clears isAdmin', async () => {
  assert.equal((await move('pending')).isAdmin, false);
});

for (const status of ['member', 'probationary']) {
  test(`moving to ${status} leaves isAdmin alone`, async () => {
    assert.equal('isAdmin' in (await move(status)), false);
  });
}
