import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertLocalEnv } from '../e2e/env';

const local = {
  DATABASE_URL: 'postgresql://u:p@127.0.0.1:54322/postgres',
  DIRECT_URL: 'postgresql://u:p@localhost:54322/postgres',
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
  GITHUB_API_URL: 'http://127.0.0.1:3101',
  GITHUB_OAUTH_URL: 'http://127.0.0.1:3101',
};

test('the E2E guard accepts the local stack', () => {
  assert.doesNotThrow(() => assertLocalEnv(local));
});

test('the E2E guard rejects anything else', () => {
  const remote = 'postgresql://u:p@db.example.supabase.co:5432/postgres';
  for (const bad of [
    { DATABASE_URL: undefined },
    { DATABASE_URL: 'not a url' },
    { DATABASE_URL: remote },
    { DATABASE_URL: `${local.DATABASE_URL}?host=db.example.com` },
    { DIRECT_URL: remote },
    { NEXT_PUBLIC_SUPABASE_URL: undefined },
    { NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co' },
    { NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:54321' },
    { GITHUB_API_URL: undefined },
    { GITHUB_API_URL: 'https://api.github.com' },
    { GITHUB_OAUTH_URL: 'https://github.com' },
  ]) {
    assert.throws(() => assertLocalEnv({ ...local, ...bad }), /E2E aborted/, JSON.stringify(bad));
  }
});
