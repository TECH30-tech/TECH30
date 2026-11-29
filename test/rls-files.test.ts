// Rules for the hand-run SQL in supabase/. The database side is in submissions-db.test.ts.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const statements = (file: string) => readFileSync(file, 'utf8').replace(/--.*$/gm, '');

test('no file forces Row Level Security, which would block the app as table owner', () => {
  for (const file of ['supabase/enable_rls.sql', 'supabase/submissions_rls.sql']) {
    assert.doesNotMatch(statements(file), /FORCE\s+ROW\s+LEVEL\s+SECURITY/i, file);
  }
});

test('enable_rls.sql only enables RLS: no policies, no grants', () => {
  assert.doesNotMatch(statements('supabase/enable_rls.sql'), /\b(CREATE|ALTER|DROP)\s+POLICY\b|\b(GRANT|REVOKE)\b/i);
});
