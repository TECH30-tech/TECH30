import { test } from 'node:test';
import assert from 'node:assert/strict';
import { githubApiUrl, githubOAuthUrl } from '../lib/github/urls';

const overrides = { GITHUB_API_URL: 'http://127.0.0.1:1', GITHUB_OAUTH_URL: 'http://127.0.0.1:2' };
const urls = (env: Record<string, string>) => [githubApiUrl(env), githubOAuthUrl(env)];
const real = ['https://api.github.com', 'https://github.com'];

test('production ignores the GitHub overrides, even with E2E=1', () => {
  assert.deepEqual(urls({ ...overrides, E2E: '1', NODE_ENV: 'production' }), real);
});

test('the overrides need E2E=1', () => {
  assert.deepEqual(urls({ ...overrides, NODE_ENV: 'development' }), real);
  assert.deepEqual(urls({ ...overrides, NODE_ENV: 'test', E2E: 'true' }), real);
});

test('E2E=1 outside production honors them', () => {
  assert.deepEqual(urls({ ...overrides, E2E: '1', NODE_ENV: 'development' }), Object.values(overrides));
  assert.deepEqual(urls({ E2E: '1', NODE_ENV: 'development' }), real);
});
