import assert from 'node:assert/strict';
import test from 'node:test';
import { profileSchema } from '@/lib/validations/profile';

test('profile update strips disallowed status field', () => {
  const result = profileSchema.safeParse({ name: 'Ada', status: 'member' });
  assert.equal(result.success, true);
  assert.equal('status' in result.data!, false);
});

test('profile update strips disallowed admin flags', () => {
  const result = profileSchema.safeParse({ name: 'Ada', isAdmin: true });
  assert.equal(result.success, true);
  assert.equal('isAdmin' in result.data!, false);
});

test('profile update strips disallowed points field', () => {
  const result = profileSchema.safeParse({ name: 'Ada', points: 50 });
  assert.equal(result.success, true);
  assert.equal('points' in result.data!, false);
});

test('profile update strips disallowed member id', () => {
  const result = profileSchema.safeParse({ name: 'Ada', memberId: 'T30-XXXX-0001' });
  assert.equal(result.success, true);
  assert.equal('memberId' in result.data!, false);
});

test('profile update keeps allowed fields', () => {
  const result = profileSchema.safeParse({ name: 'Ada', year: 3 });
  assert.equal(result.success, true);
  assert.equal(result.data!.name, 'Ada');
  assert.equal(result.data!.year, 3);
});
