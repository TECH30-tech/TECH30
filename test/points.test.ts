import assert from 'node:assert/strict';
import test from 'node:test';
import { rankWithTies, getMonthStartAsiaKolkata } from '@/lib/points';

test('rankWithTies assigns shared ranks and skips positions', () => {
  const rows = [
    { id: 'a', points: 100 },
    { id: 'b', points: 100 },
    { id: 'c', points: 90 },
    { id: 'd', points: 80 },
    { id: 'e', points: 80 },
    { id: 'f', points: 70 },
  ];

  const ranked = rankWithTies(rows);
  assert.equal(ranked[0].rank, 1);
  assert.equal(ranked[1].rank, 1);
  assert.equal(ranked[2].rank, 3);
  assert.equal(ranked[3].rank, 4);
  assert.equal(ranked[4].rank, 4);
  assert.equal(ranked[5].rank, 6);
});

test('rankWithTies handles a single row', () => {
  const ranked = rankWithTies([{ id: 'only', points: 5 }]);
  assert.equal(ranked[0].rank, 1);
});

test('rankWithTies handles all ties', () => {
  const ranked = rankWithTies([
    { id: 'a', points: 10 },
    { id: 'b', points: 10 },
    { id: 'c', points: 10 },
  ]);
  assert.equal(ranked[0].rank, 1);
  assert.equal(ranked[1].rank, 1);
  assert.equal(ranked[2].rank, 1);
});

test('getMonthStartAsiaKolkata returns midnight IST of the first of the current month', () => {
  const start = getMonthStartAsiaKolkata();

  // Convert back to Asia/Kolkata parts and assert day 1 and time 00:00:00.
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(start);

  const get = (type: string) => parts.find((p) => p.type === type)?.value;

  assert.equal(get('day'), '01');
  assert.equal(get('hour'), '00');
  assert.equal(get('minute'), '00');
  assert.equal(get('second'), '00');
});
