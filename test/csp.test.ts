import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCsp } from '@/lib/csp';

test('CSP carries the per-request nonce with strict-dynamic', () => {
  const csp = buildCsp('abc123');
  assert.ok(csp.includes("script-src 'self' 'nonce-abc123' 'strict-dynamic'"), csp);
});

test('CSP never allows inline scripts', () => {
  const csp = buildCsp('abc123');
  assert.ok(!/script-src[^;]*'unsafe-inline'/.test(csp), csp);
});
