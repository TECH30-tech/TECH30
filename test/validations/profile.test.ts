import assert from 'node:assert/strict';
import test from 'node:test';
import { profileSchema } from '@/lib/validations/profile';

test('profile update strips disallowed status field', () => {
  const result = profileSchema.safeParse({ name: 'Ada', status: 'member' });
  assert.equal(result.success, true);
  assert.equal('status' in result.data!, false);
});

test('profile update strips disallowed admin flags', () => {
  const result = profileSchema.safeParse({ name: 'Ada', isAdmin: true });
  assert.equal(result.success, true);
  assert.equal('isAdmin' in result.data!, false);
});

test('profile update strips disallowed points field', () => {
  const result = profileSchema.safeParse({ name: 'Ada', points: 50 });
  assert.equal(result.success, true);
  assert.equal('points' in result.data!, false);
});

test('profile update strips disallowed member id', () => {
  const result = profileSchema.safeParse({ name: 'Ada', memberId: 'T30-XXXX-0001' });
  assert.equal(result.success, true);
  assert.equal('memberId' in result.data!, false);
});

test('profile update keeps allowed fields', () => {
  const result = profileSchema.safeParse({ name: 'Ada', year: 3 });
  assert.equal(result.success, true);
  assert.equal(result.data!.name, 'Ada');
  assert.equal(result.data!.year, 3);
});

test('profile links must be https', () => {
  const good = profileSchema.safeParse({ links: ['https://example.com'] });
  assert.equal(good.success, true);

  for (const bad of [
    'javascript:alert(document.cookie)',
    'data:text/html,<script>alert(1)</script>',
    'http://example.com',
    'ftp://example.com',
  ]) {
    const result = profileSchema.safeParse({ links: [bad] });
    assert.equal(result.success, false, `expected ${bad} to be rejected`);
  }
});

test('professional summary accepts 600 characters after trimming', () => {
  const result = profileSchema.safeParse({ bio: `  ${'a'.repeat(600)}  ` });
  assert.equal(result.success, true);
  assert.equal(result.data!.bio!.length, 600);
});

test('professional summary rejects 601 characters', () => {
  const result = profileSchema.safeParse({ bio: 'a'.repeat(601) });
  assert.equal(result.success, false);
  assert.equal(
    result.error!.issues[0].message,
    'Professional summary must be 600 characters or fewer'
  );
});
