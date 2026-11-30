import assert from 'node:assert/strict';
import test from 'node:test';
import { parseRepoUrl } from '@/lib/github/repo-url';

test('accepts https and bare repository URLs', () => {
  for (const input of [
    'https://github.com/vercel/next.js',
    'github.com/vercel/next.js',
    'https://github.com/vercel/next.js/',
    'https://github.com/vercel/next.js///',
    'https://github.com/vercel/next.js.git',
    'github.com/vercel/next.js.git/',
    'HTTPS://GitHub.com/vercel/next.js',
  ]) {
    assert.deepEqual(parseRepoUrl(input), { owner: 'vercel', name: 'next.js' }, input);
  }
});

test('keeps legal punctuation in names', () => {
  assert.deepEqual(parseRepoUrl('github.com/a-b/.github'), { owner: 'a-b', name: '.github' });
  assert.deepEqual(parseRepoUrl('github.com/a/my_repo-2.x'), { owner: 'a', name: 'my_repo-2.x' });
  assert.deepEqual(parseRepoUrl('github.com/a/x.github.io'), { owner: 'a', name: 'x.github.io' });
});

function rejects(inputs: string[]) {
  for (const input of inputs) assert.equal(parseRepoUrl(input), null, JSON.stringify(input));
}

test('rejects other hosts, schemes and forms', () => {
  rejects([
    '',
    'https://gitlab.com/o/r',
    'https://github.com.evil.com/o/r',
    'https://evilgithub.com/o/r',
    'https://evil.com/github.com/o/r',
    'https://www.github.com/o/r',
    'https://api.github.com/o/r',
    'https://github.com@evil.com/o/r',
    'https://user@github.com/o/r',
    'https://github.com:443/o/r',
    'https://github.com./o/r',
    'http://github.com/o/r',
    'ssh://github.com/o/r',
    'git@github.com:o/r.git',
    '//github.com/o/r',
    'https:/github.com/o/r',
    'https:\\\\github.com\\o\\r',
    'o/r',
    'javascript:alert(1)//github.com/o/r',
    ' https://github.com/o/r',
    'https://github.com/o/r ',
    'https://github.com/o/r\n',
  ]);
});

test('rejects missing or extra path segments and traversal', () => {
  rejects([
    'github.com',
    'github.com/',
    'github.com/owner',
    'github.com//repo',
    'github.com/o//r',
    'github.com/o/r/tree/main',
    'github.com/o/r/issues',
    'github.com/o/.',
    'github.com/o/..',
    'github.com/o/.git',
    'github.com/o/r.git.git',
    'github.com/../r',
    'github.com/o/../../user',
    'github.com/o/%2e%2e',
    'github.com/o/r%2Fextra',
    'github.com/-owner/r',
    'github.com/own er/r',
    'github.com/own_er/r',
  ]);
});

test('rejects query strings and fragments', () => {
  rejects([
    'github.com/o/r?tab=readme',
    'github.com/o/r/?a=1',
    'github.com/o/r#readme',
    'github.com?x=/o/r',
    'https://github.com/o/r&x=1',
  ]);
});

test('rejects unicode look-alikes and control characters', () => {
  rejects([
    'github.com/o/r\u0000',
    'githuв.com/o/r', // Cyrillic ve
    'gіthub.com/o/r', // Cyrillic i
    'github。com/o/r', // ideographic full stop
    'github.com∕o∕r', // division slash
    'github.com/o/ſecret', // long s
    'github.com/King/r', // Kelvin sign
    'github.com/o/r​', // zero width space
    'github.com/o/ｒepo', // fullwidth r
    '﻿github.com/o/r',
  ]);
});

test('rejects over-long input quickly', () => {
  const started = Date.now();
  rejects([
    `github.com/${'a'.repeat(40)}/r`,
    `github.com/o/${'r'.repeat(101)}`,
    `github.com/o/r${'/'.repeat(1_000_000)}`,
    `github.com/o/${'a'.repeat(1_000_000)}`,
    `${'/'.repeat(1_000_000)}x`,
  ]);
  assert.ok(Date.now() - started < 500);
  assert.ok(parseRepoUrl(`github.com/${'a'.repeat(39)}/${'r'.repeat(100)}.git`));
});
