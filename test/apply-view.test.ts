import assert from 'node:assert/strict';
import test from 'node:test';
import {
  changedFields,
  identityLine,
  isDeliberateConfirm,
  liveUrlError,
  percent,
  relativeTime,
  repoKey,
  topLanguages,
} from '@/app/apply/view';

const saved = { repo_url: 'https://github.com/a/b', live_project_url: '', parts: 'p', hardest_problem: 'h' };

test('identity line never has empty separators and falls back to the email', () => {
  const email = 'a@b.test';
  assert.equal(identityLine({ branch: 'CSE', year: 3, memberId: 'T30-AAAA-1111', email }), 'CSE · YEAR 3 · T30-AAAA-1111');
  assert.equal(identityLine({ branch: null, year: 2, memberId: '', email }), 'YEAR 2');
  assert.equal(identityLine({ branch: ' ', year: null, memberId: null, email }), email);
});

test('autosave sends only changed fields the server will accept', () => {
  assert.deepEqual(changedFields(saved, saved), {});
  assert.deepEqual(changedFields({ ...saved, parts: 'new' }, saved), { parts: 'new' });
  assert.deepEqual(changedFields({ ...saved, live_project_url: 'https://project.example' }, saved), { live_project_url: 'https://project.example' });
  assert.deepEqual(changedFields({ ...saved, repo_url: '' }, saved), { repo_url: '' });
  assert.deepEqual(changedFields({ ...saved, repo_url: 'github.com/half' }, saved), {});
  assert.deepEqual(changedFields({ ...saved, parts: 'x'.repeat(401), hardest_problem: 'ok' }, saved), {
    hardest_problem: 'ok',
  });
});

test('autosave leaves out an invalid live URL and keeps the other fields', () => {
  for (const live_project_url of ['htt', 'http://x.com', 'javascript:alert(1)', 'not a url']) {
    assert.deepEqual(changedFields({ ...saved, live_project_url, parts: 'new' }, saved), { parts: 'new' }, live_project_url);
    assert.equal(liveUrlError(live_project_url), 'Use an HTTPS link', live_project_url);
  }
  assert.deepEqual(changedFields({ ...saved, live_project_url: 'https://x.com', parts: 'new' }, saved), {
    parts: 'new',
    live_project_url: 'https://x.com',
  });
  // Clearing is valid: '' and spaces are sent so the server clears the field.
  const stored = { ...saved, live_project_url: 'https://x.com' };
  assert.deepEqual(changedFields({ ...stored, live_project_url: '' }, stored), { live_project_url: '' });
  assert.deepEqual(changedFields({ ...stored, live_project_url: '  ' }, stored), { live_project_url: '  ' });
  assert.equal(liveUrlError(''), null);
  assert.equal(liveUrlError(' https://x.com '), null);
  assert.equal(liveUrlError(`https://x.com/${'a'.repeat(2048)}`) !== null, true);
});

test('evidence formatting', () => {
  assert.equal(repoKey(' github.com/Acme/Rocket.git '), 'acme/rocket');
  assert.equal(repoKey('nope'), null);
  assert.equal(topLanguages({ CSS: 100, TypeScript: 890, Shell: 10 }), 'TypeScript 89% · CSS 10%');
  assert.equal(topLanguages({}), '—');
  assert.deepEqual([percent(87 / 142), percent(0.001), percent(0), percent(1)], ['61%', '<1%', '0%', '100%']);
  const now = Date.parse('2026-11-29T12:00:00Z');
  assert.equal(relativeTime('2026-11-27T12:00:00Z', now), '2 days ago');
  assert.equal(relativeTime('2026-11-29T11:59:40Z', now), 'just now');
  assert.equal(relativeTime(null, now), '—');
});

test('a double click or held key does not confirm a submit', () => {
  assert.equal(isDeliberateConfirm(1_000, 1_000), false);
  assert.equal(isDeliberateConfirm(1_000, 1_599), false);
  assert.equal(isDeliberateConfirm(1_000, 1_600), true);
});
