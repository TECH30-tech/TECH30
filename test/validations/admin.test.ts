import assert from 'node:assert/strict';
import test from 'node:test';
import { statusChangeSchema } from '@/lib/validations/admin';
import { MemberStatus } from '@prisma/client';

const valid = ['member', 'probationary', 'pending'] as const;

for (const status of valid) {
  test(`accepts status ${status}`, () => {
    const result = statusChangeSchema.safeParse({ status });
    assert.equal(result.success, true);
    assert.equal((result as { success: true; data: { status: MemberStatus } }).data.status, status);
  });
}

test('rejects unknown status values', () => {
  const result = statusChangeSchema.safeParse({ status: 'admin' });
  assert.equal(result.success, false);
});

test('rejects attempts to set is_admin', () => {
  const result = statusChangeSchema.safeParse({ status: 'member', is_admin: true });
  assert.equal(result.success, false);
});

test('rejects empty body', () => {
  const result = statusChangeSchema.safeParse({});
  assert.equal(result.success, false);
});
