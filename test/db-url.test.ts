import assert from 'node:assert/strict';
import test from 'node:test';
import { withPoolDefaults } from '@/lib/db-url';

const base = 'postgresql://user:p%40ss@db.example.test:6543/postgres';

test('adds the pool settings when the URL has none', () => {
  assert.equal(withPoolDefaults(base), `${base}?connection_limit=5&pool_timeout=15`);
  assert.equal(withPoolDefaults(`${base}?pgbouncer=true`), `${base}?pgbouncer=true&connection_limit=5&pool_timeout=15`);
});

test('values in the URL win, and the password is left as written', () => {
  const set = `${base}?pgbouncer=true&connection_limit=1&pool_timeout=30`;
  assert.equal(withPoolDefaults(set), set);
  assert.equal(withPoolDefaults(`${base}?connection_limit=9`), `${base}?connection_limit=9&pool_timeout=15`);
});
