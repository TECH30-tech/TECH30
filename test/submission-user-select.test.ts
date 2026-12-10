import assert from 'node:assert/strict';
import test from 'node:test';
import { submissionUserSelect } from '@/lib/submission-user-select';

test('admin select includes email', () => {
  assert.equal(submissionUserSelect(true).email, true);
});

test('non-admin select has no email key', () => {
  assert.equal('email' in submissionUserSelect(false), false);
});
