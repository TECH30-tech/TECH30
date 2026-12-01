// Pure helpers for the /apply form.
import { ANSWER_MAX, answerLength } from '@/lib/apply/limits';
import { parseRepoUrl } from '@/lib/github/repo-url';
import { liveProjectUrl } from '@/lib/validations/apply';

export interface Fields {
  repo_url: string;
  live_project_url: string;
  parts: string;
  hardest_problem: string;
}

export interface Stats {
  languages: Record<string, number>;
  contributors: { login: string; commits: number }[];
  total_commits: number;
  account_commits: number;
  commit_share: number;
  last_pushed_at: string | null;
}

/** "CSE · YEAR 3 · T30-…", or the email when the profile has none of those. */
export function identityLine(p: {
  branch: string | null;
  year: number | null;
  memberId: string | null;
  email: string;
}): string {
  const parts = [p.branch, p.year ? `YEAR ${p.year}` : null, p.memberId].filter((v) => v?.trim());
  return parts.length ? parts.join(' · ') : p.email;
}

export function repoKey(url: string): string | null {
  const repo = parseRepoUrl(url.trim());
  return repo ? `${repo.owner}/${repo.name}`.toLowerCase() : null;
}

/** What autosave sends: changed fields only, leaving out anything the server would refuse. */
export function changedFields(current: Fields, saved: Fields): Partial<Fields> {
  const changed: Partial<Fields> = {};
  const url = current.repo_url.trim();
  if (current.repo_url !== saved.repo_url && (!url || repoKey(url))) changed.repo_url = current.repo_url;
  for (const field of ['parts', 'hardest_problem'] as const) {
    if (current[field] !== saved[field] && answerLength(current[field]) <= ANSWER_MAX) changed[field] = current[field];
  }
  if (current.live_project_url !== saved.live_project_url && !liveUrlError(current.live_project_url)) {
    changed.live_project_url = current.live_project_url;
  }
  return changed;
}

/** Why the server would refuse this live URL; null when it is empty or valid. */
export function liveUrlError(url: string): string | null {
  if (!url.trim()) return null;
  const parsed = liveProjectUrl.safeParse(url);
  return parsed.success ? null : (parsed.error.issues[0]?.message ?? 'Invalid link');
}

/** True while a field holds something `changedFields` never sends. */
export function hasRefusedField(f: Fields): boolean {
  const url = f.repo_url.trim();
  if (url && !repoKey(url)) return true;
  return [f.parts, f.hardest_problem].some((answer) => answerLength(answer) > ANSWER_MAX);
}

export function topLanguages(languages: Record<string, number>): string {
  const total = Object.values(languages).reduce((sum, bytes) => sum + bytes, 0);
  if (!total) return '—';
  return Object.entries(languages)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([name, bytes]) => `${name} ${percent(bytes / total)}`)
    .join(' · ');
}

export function percent(fraction: number): string {
  const rounded = Math.round(fraction * 100);
  return rounded === 0 && fraction > 0 ? '<1%' : `${rounded}%`;
}

export function relativeTime(iso: string | null, now = Date.now()): string {
  if (!iso) return '—';
  const seconds = (new Date(iso).getTime() - now) / 1000;
  const format = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 31_536_000],
    ['month', 2_592_000],
    ['day', 86_400],
    ['hour', 3_600],
    ['minute', 60],
  ];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit);
  }
  return 'just now';
}

/**
 * Whether a press on "CONFIRM · FINAL" counts. A double click or a held key
 * arrives within a moment of the first press, and must not submit.
 */
export const CONFIRM_DELAY_MS = 600;
export const isDeliberateConfirm = (armedAt: number, now: number) => now - armedAt >= CONFIRM_DELAY_MS;

export const clockTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
