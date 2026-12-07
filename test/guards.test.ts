import assert from 'node:assert/strict';
import test from 'node:test';
import { canChangeStatus, canSeeSubmissions } from '@/lib/guards';

test('blocks changing your own status', () => {
  assert.equal(canChangeStatus('user-1', { id: 'user-1', isOwner: false }), false);
});

test('blocks changing an owner status', () => {
  assert.equal(canChangeStatus('user-1', { id: 'user-2', isOwner: true }), false);
});

test('allows changing another non-owner status', () => {
  assert.equal(canChangeStatus('user-1', { id: 'user-2', isOwner: false }), true);
});

test('submissions: members and active admins only', () => {
  const p = (status: string, isAdmin = false, isOwner = false) => ({ status, isAdmin, isOwner });
  assert.equal(canSeeSubmissions(p('member')), true);
  assert.equal(canSeeSubmissions(p('probationary')), false);
  assert.equal(canSeeSubmissions(p('pending')), false);
  assert.equal(canSeeSubmissions(p('probationary', true)), true);
  assert.equal(canSeeSubmissions(p('pending', true)), false);
  assert.equal(canSeeSubmissions(p('pending', false, true)), true);
  assert.equal(canSeeSubmissions(null), false);
});
