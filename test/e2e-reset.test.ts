import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

// The E2E reset truncates every table. A migration that seeds one must also be
// handled in e2e/global-setup.ts.
test('no migration inserts rows', () => {
  const root = 'prisma/migrations';
  const seeding = readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.sql'))
    .filter((file) => /\b(insert\s+into|copy\s+\S+\s+from)\b/i.test(readFileSync(`${root}/${file}`, 'utf8')));
  assert.deepEqual(seeding, []);
});
