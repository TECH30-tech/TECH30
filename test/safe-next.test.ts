import assert from 'node:assert/strict';
import test from 'node:test';
import { safeNext } from '@/lib/safe-next';

const origin = 'https://tech30.in';

test('keeps same-origin paths', () => {
  assert.equal(safeNext('/v/T30-ABCD-1234?x=1', origin), '/v/T30-ABCD-1234?x=1');
});

test('rejects off-site redirects', () => {
  for (const bad of [null, '', 'https://evil.com', '//evil.com', '/\\evil.com', '/\t/evil.com', '/\n/evil.com', '/\\\\evil.com']) {
    assert.equal(safeNext(bad, origin), '/profile', JSON.stringify(bad));
  }
});
