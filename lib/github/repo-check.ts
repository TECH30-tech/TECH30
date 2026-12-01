// Server only: reads a public repository with GITHUB_TOKEN.
import { setTimeout as sleep } from 'node:timers/promises';
import { z } from 'zod';
import type { RepoRef } from '@/lib/github/repo-url';
import { githubApiUrl } from '@/lib/github/urls';

const TIMEOUT_MS = 8_000;
const CACHE_TTL_MS = 10 * 60_000;
const CACHE_MAX = 1_000;
const STATS_RETRY_DELAYS_MS = [500, 1_000, 2_000];
const CHECKING_RETRY_S = 10;
// Final answers worth keeping. 202, rate limits and errors are never cached.
const CACHEABLE = [200, 204, 404, 409, 451];

export type RepoCheck =
  | {
      result: 'verified';
      repo: RepoRef;
      /** A fork of another repository. Shown to reviewers; never blocked. */
      is_fork: boolean;
      stats: {
        languages: Record<string, number>;
        contributors: { login: string; commits: number }[];
        total_commits: number;
        account_commits: number;
        commit_share: number;
        last_pushed_at: string | null;
      };
    }
  | { result: 'not_found' | 'private' | 'not_contributor' }
  | { result: 'checking' | 'rate_limited'; retry_after: number };

/** GitHub failed in a way that says nothing about the repository. status 0 = no response. */
export class GitHubError extends Error {
  constructor(public readonly status: number) {
    super(`GitHub request failed (${status})`);
  }
}

class RateLimited extends Error {
  constructor(public readonly retryAfter: number) {
    super('GitHub rate limit');
  }
}

const repoSchema = z.object({
  full_name: z.string().regex(/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/),
  private: z.boolean(),
  fork: z.boolean(),
  visibility: z.string().optional(),
  pushed_at: z.string().nullable(),
});
const languagesSchema = z.record(z.string(), z.number());
const commitsSchema = z.array(z.unknown()).transform((list) => list.length);
// GitHub answers {} for some repositories without statistics.
const statsSchema = z
  .union([
    z.array(z.object({ total: z.number(), author: z.object({ login: z.string() }).nullable() })),
    z.object({}).transform(() => []),
  ])
  .transform((rows) =>
    rows
      .flatMap((r) => (r.author ? [{ login: r.author.login, commits: r.total }] : []))
      .sort((a, b) => b.commits - a.commits)
      .slice(0, 100),
  );

interface Hit<T> {
  status: number;
  data: T | null;
  link: string | null;
}

// shortcut: per server instance, move to a shared store if instances multiply.
const cache = new Map<string, { expires: number; hit: Hit<unknown> }>();

export function clearRepoCache() {
  cache.clear();
}

async function rateLimitDelay(res: Response): Promise<number | null> {
  if (res.status !== 429 && res.status !== 403) return null;
  const retryAfter = Number(res.headers.get('retry-after'));
  const exhausted = res.headers.get('x-ratelimit-remaining') === '0';
  if (res.status === 403 && !retryAfter && !exhausted) {
    const body = await res.text().catch(() => '');
    if (!/rate limit/i.test(body)) return null;
  }
  if (retryAfter > 0) return retryAfter;
  const reset = Number(res.headers.get('x-ratelimit-reset'));
  const untilReset = exhausted && reset ? Math.ceil(reset - Date.now() / 1000) : 0;
  return untilReset > 0 ? untilReset : 60;
}

export interface CheckOptions {
  /** Ask GitHub again instead of reading the cache. */
  fresh?: boolean;
}

async function get<T>(path: string, token: string, schema: z.ZodType<T>, options: CheckOptions = {}): Promise<Hit<T>> {
  const key = path.toLowerCase();
  const cached = cache.get(key);
  if (!options.fresh && cached && cached.expires > Date.now()) return cached.hit as Hit<T>;

  let res: Response;
  let data: T | null = null;
  try {
    res = await fetch(githubApiUrl() + path, {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'User-Agent': 'tech30-apply',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status === 200) data = schema.parse(await res.json());
  } catch {
    // Network failure, timeout or an unexpected body.
    throw new GitHubError(0);
  }

  const delay = await rateLimitDelay(res);
  if (delay !== null) throw new RateLimited(delay);

  const hit: Hit<T> = { status: res.status, data, link: res.headers.get('link') };
  if (CACHEABLE.includes(res.status)) {
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
    cache.set(key, { expires: Date.now() + CACHE_TTL_MS, hit });
  } else if (res.status !== 202) {
    throw new GitHubError(res.status);
  }
  return hit;
}

// With per_page=1 the number of the last page is the number of commits.
async function countCommits(path: string, token: string, options: CheckOptions): Promise<number> {
  const hit = await get(path, token, commitsSchema, options);
  if (hit.status !== 200) return 0; // 409: empty repository
  const last = hit.link?.match(/[?&]page=(\d+)[^>]*>;\s*rel="last"/);
  return last ? Number(last[1]) : (hit.data ?? 0);
}

/**
 * login must come from the verified GitHub link, never from user input.
 * Commit counts cover the default branch, merge commits included.
 */
export async function checkRepo(
  repo: RepoRef,
  login: string,
  token: string,
  options: CheckOptions = {},
): Promise<RepoCheck> {
  try {
    const info = await get(`/repos/${repo.owner}/${repo.name}`, token, repoSchema, options);
    if (!info.data) return { result: 'not_found' };
    if (info.data.private || (info.data.visibility ?? 'public') !== 'public') return { result: 'private' };

    // GitHub's own spelling, which also follows renames.
    const [owner, name] = info.data.full_name.split('/');
    const base = `/repos/${owner}/${name}`;

    const [total, mine] = await Promise.all([
      countCommits(`${base}/commits?per_page=1`, token, options),
      countCommits(`${base}/commits?per_page=1&author=${encodeURIComponent(login)}`, token, options),
    ]);
    if (mine === 0 || total === 0) return { result: 'not_contributor' };

    const statsPath = `${base}/stats/contributors`;
    const [languages, firstStats] = await Promise.all([
      get(`${base}/languages`, token, languagesSchema, options),
      get(statsPath, token, statsSchema, options),
    ]);
    let stats = firstStats;
    for (const delay of STATS_RETRY_DELAYS_MS) {
      if (stats.status !== 202) break;
      await sleep(delay);
      stats = await get(statsPath, token, statsSchema, options);
    }
    if (stats.status === 202) return { result: 'checking', retry_after: CHECKING_RETRY_S };

    return {
      result: 'verified',
      repo: { owner, name },
      is_fork: info.data.fork,
      stats: {
        languages: languages.data ?? {},
        contributors: stats.data ?? [],
        total_commits: total,
        account_commits: mine,
        commit_share: Math.min(1, Math.round((mine / total) * 10_000) / 10_000),
        last_pushed_at: info.data.pushed_at,
      },
    };
  } catch (error) {
    if (error instanceof RateLimited) return { result: 'rate_limited', retry_after: error.retryAfter };
    throw error;
  }
}
