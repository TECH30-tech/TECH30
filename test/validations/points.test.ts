import assert from 'node:assert/strict';
import test from 'node:test';
import { pointsAwardSchema } from '@/lib/validations/points';

test('accepts positive points with reason', () => {
  const result = pointsAwardSchema.safeParse({ points: 10, reason: 'Helped run the workshop' });
  assert.equal(result.success, true);
});

test('accepts negative points', () => {
  const result = pointsAwardSchema.safeParse({ points: -5, reason: 'Late submission' });
  assert.equal(result.success, true);
});

test('rejects zero points', () => {
  const result = pointsAwardSchema.safeParse({ points: 0, reason: 'No change' });
  assert.equal(result.success, false);
});

test('rejects points above 100', () => {
  const result = pointsAwardSchema.safeParse({ points: 101, reason: 'Too generous' });
  assert.equal(result.success, false);
});

test('rejects points below -100', () => {
  const result = pointsAwardSchema.safeParse({ points: -101, reason: 'Too harsh' });
  assert.equal(result.success, false);
});

test('rejects fractional points', () => {
  const result = pointsAwardSchema.safeParse({ points: 10.5, reason: 'Partial credit' });
  assert.equal(result.success, false);
});

test('rejects missing reason', () => {
  const result = pointsAwardSchema.safeParse({ points: 10 });
  assert.equal(result.success, false);
});

test('rejects empty reason', () => {
  const result = pointsAwardSchema.safeParse({ points: 10, reason: '   ' });
  assert.equal(result.success, false);
});

test('rejects reason over 120 characters', () => {
  const result = pointsAwardSchema.safeParse({ points: 10, reason: 'a'.repeat(121) });
  assert.equal(result.success, false);
});

test('accepts reason at exactly 120 characters', () => {
  const result = pointsAwardSchema.safeParse({ points: 10, reason: 'a'.repeat(120) });
  assert.equal(result.success, true);
});
