// Every 429 says when to retry, in whole seconds.
import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';
import { ORIGIN } from './route-harness';

test('retryAfterSeconds rounds up to whole seconds, at least 1', async () => {
  const { retryAfterSeconds } = await import('@/lib/http');
  assert.equal(retryAfterSeconds(0), '1');
  assert.equal(retryAfterSeconds(1), '1');
  assert.equal(retryAfterSeconds(1000), '1');
  assert.equal(retryAfterSeconds(1001), '2');
});

test('a 429 thrown in a handler carries Retry-After; body and status unchanged', async () => {
  const { defineRoute, tooManyRequests, HttpError } = await import('@/lib/http');
  const request = () => new NextRequest(`${ORIGIN}/api/x`);
  const timed = defineRoute(async () => tooManyRequests(2500, 'Slow down'), { rateLimit: false });
  const res = await timed(request());
  assert.equal(res.status, 429);
  assert.equal(res.headers.get('retry-after'), '3');
  const body = await res.json();
  assert.deepEqual(body.error, { code: 'rate_limited', message: 'Slow down' });

  const untimed = defineRoute(async () => {
    throw new HttpError('rate_limited', 'x', 429);
  }, { rateLimit: false });
  assert.equal((await untimed(request())).headers.get('retry-after'), '60');
});

test('the per-route limiter sends Retry-After', async () => {
  const { defineRoute } = await import('@/lib/http');
  const route = defineRoute(async () => ({}), { rateLimit: { rpm: 1, burst: 1, key: 'retry-after-test' } });
  const req = () => new NextRequest(`${ORIGIN}/api/y`, { headers: { 'x-real-ip': '203.0.113.9' } });
  assert.equal((await route(req())).status, 200);
  const limited = await route(req());
  assert.equal(limited.status, 429);
  assert.match(limited.headers.get('retry-after') ?? '', /^[1-9]\d*$/);
});
