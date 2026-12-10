import assert from 'node:assert/strict';
import test from 'node:test';
import { copyText } from '@/app/submissions/copyText';

// Node defines `navigator` as a getter-only global, so plain assignment fails.
const set = (k: string, v: unknown) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });

test('copyText uses the Clipboard API', async () => {
  let got = '';
  set('navigator', { clipboard: { writeText: async (t: string) => { got = t; } } });
  assert.equal(await copyText('a@b.c'), true);
  assert.equal(got, 'a@b.c');
});

test('copyText falls back to execCommand when the Clipboard API rejects', async () => {
  let removed = false;
  set('navigator', { clipboard: { writeText: async () => { throw new Error('denied'); } } });
  set('document', {
    createElement: () => ({ setAttribute() {}, style: {}, select() {}, remove() { removed = true; } }),
    body: { appendChild() {} },
    execCommand: (c: string) => c === 'copy',
  });
  assert.equal(await copyText('a@b.c'), true);
  assert.equal(removed, true);
});

test('copyText reports failure instead of throwing', async () => {
  set('navigator', {});
  set('document', { createElement: () => { throw new Error('no dom'); } });
  assert.equal(await copyText('a@b.c'), false);
});
