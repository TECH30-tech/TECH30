import assert from 'node:assert/strict';
import test from 'node:test';
import { canChangeStatus } from '@/lib/guards';

test('blocks changing your own status', () => {
  assert.equal(canChangeStatus('user-1', { id: 'user-1', isOwner: false }), false);
});

test('blocks changing an owner status', () => {
  assert.equal(canChangeStatus('user-1', { id: 'user-2', isOwner: true }), false);
});

test('allows changing another non-owner status', () => {
  assert.equal(canChangeStatus('user-1', { id: 'user-2', isOwner: false }), true);
});
