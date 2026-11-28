import assert from 'node:assert/strict';
import test from 'node:test';
import { MemberStatus } from '@prisma/client';
import { buildWhere, paginate, MEMBERS_PAGE_SIZE } from '@/lib/members-queries';

test('buildWhere filters by status only by default', () => {
  const where = buildWhere(MemberStatus.member, {});
  assert.deepEqual(where, { status: MemberStatus.member });
});

test('buildWhere never includes pending for public pages', () => {
  const where = buildWhere(MemberStatus.probationary, {});
  assert.equal(where.status, MemberStatus.probationary);
  assert.equal(Object.keys(where).length, 1);
});

test('buildWhere applies name search case-insensitively', () => {
  const where = buildWhere(MemberStatus.member, { q: 'Ada' });
  assert.deepEqual(where.name, { contains: 'Ada', mode: 'insensitive' });
});

test('buildWhere ignores empty search', () => {
  const where = buildWhere(MemberStatus.member, { q: '   ' });
  assert.equal(where.name, undefined);
});

test('buildWhere applies branch and year filters', () => {
  const where = buildWhere(MemberStatus.member, { branch: 'CSE', year: '3' });
  assert.deepEqual(where.branch, { equals: 'CSE', mode: 'insensitive' });
  assert.equal(where.year, 3);
});

test('paginate starts at page 1 by default', () => {
  const p = paginate(100, undefined, MEMBERS_PAGE_SIZE);
  assert.equal(p.currentPage, 1);
  assert.equal(p.skip, 0);
  assert.equal(p.take, MEMBERS_PAGE_SIZE);
  assert.equal(p.hasPrev, false);
  assert.equal(p.hasNext, true);
});

test('paginate clamps to valid range', () => {
  assert.equal(paginate(10, '0', 5).currentPage, 1);
  assert.equal(paginate(10, '-1', 5).currentPage, 1);
  assert.equal(paginate(10, '99', 5).currentPage, 2);
  assert.equal(paginate(10, 'garbage', 5).currentPage, 1);
});

test('paginate reports no next page on last page', () => {
  const p = paginate(10, '2', 5);
  assert.equal(p.currentPage, 2);
  assert.equal(p.skip, 5);
  assert.equal(p.hasNext, false);
  assert.equal(p.hasPrev, true);
});

test('paginate handles zero results', () => {
  const p = paginate(0, '1', MEMBERS_PAGE_SIZE);
  assert.equal(p.totalPages, 1);
  assert.equal(p.hasNext, false);
  assert.equal(p.skip, 0);
});
