import assert from 'node:assert/strict';
import test from 'node:test';
import { devAuthEmail } from '@/lib/dev-auth';

test('dev auth bypass only runs under next dev with DEV_AUTH_EMAIL set', () => {
  const email = ' Me@Example.com ';
  assert.equal(devAuthEmail({ NODE_ENV: 'development', DEV_AUTH_EMAIL: email }), 'me@example.com');
  assert.equal(devAuthEmail({ NODE_ENV: 'production', DEV_AUTH_EMAIL: email }), null);
  assert.equal(devAuthEmail({ NODE_ENV: 'test', DEV_AUTH_EMAIL: email }), null);
  assert.equal(devAuthEmail({ DEV_AUTH_EMAIL: email }), null);
  assert.equal(devAuthEmail({ NODE_ENV: 'development' }), null);
  assert.equal(devAuthEmail({ NODE_ENV: 'development', DEV_AUTH_EMAIL: '  ' }), null);
});
