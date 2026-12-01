import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCsp } from '../lib/csp';

const PRODUCTION =
  "default-src 'self'; script-src 'self' 'nonce-abc' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; " +
  "img-src 'self' data: https:; font-src 'self' data:; " +
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co; " +
  "frame-ancestors 'none'; base-uri 'self'; form-action 'self'";
const local = { NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321' };

test('the production CSP never includes the local Supabase address', () => {
  assert.equal(buildCsp('abc', { ...local, NODE_ENV: 'production' }), PRODUCTION);
  assert.equal(buildCsp('abc', { ...local, NODE_ENV: 'production', E2E: '1' }), PRODUCTION);
});

test('E2E=1 outside production adds it to connect-src only', () => {
  const csp = buildCsp('abc', { ...local, NODE_ENV: 'test', E2E: '1' });
  assert.equal(
    csp,
    PRODUCTION.replace('wss://*.supabase.co', 'wss://*.supabase.co http://127.0.0.1:54321'),
  );
});

test('development without E2E=1 does not add it', () => {
  assert.doesNotMatch(buildCsp('abc', { ...local, NODE_ENV: 'development' }), /127\.0\.0\.1/);
});
