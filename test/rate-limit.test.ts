import assert from 'node:assert/strict';
import test from 'node:test';
import { rateLimit } from '@/lib/rate-limit';

test('allows requests under the limit', () => {
  const key = 'test-under-limit';
  for (let i = 0; i < 5; i++) {
    const result = rateLimit(key, { rpm: 60, burst: 5 });
    assert.equal(result.allowed, true);
  }
});

test('blocks requests over the burst', () => {
  const key = 'test-over-burst';
  for (let i = 0; i < 5; i++) {
    rateLimit(key, { rpm: 60, burst: 5 });
  }
  const result = rateLimit(key, { rpm: 60, burst: 5 });
  assert.equal(result.allowed, false);
});

test('uses rpm as burst when burst is omitted', () => {
  const key = 'test-rpm-burst';
  for (let i = 0; i < 10; i++) {
    rateLimit(key, { rpm: 10 });
  }
  const result = rateLimit(key, { rpm: 10 });
  assert.equal(result.allowed, false);
});
