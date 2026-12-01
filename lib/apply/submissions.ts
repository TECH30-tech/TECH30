import { Prisma, type Submission } from '@prisma/client';
import type { Tx } from '@/lib/apply/db';
import type { RepoRef } from '@/lib/github/repo-url';
import { HttpError, tooManyRequests } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';

export const BODY_LIMIT = 16 * 1024;

// Repo checks and submits share the server's GitHub quota (5,000 calls an hour,
// up to 8 per check): 30 at once, then one a minute for each account.
export const limitGitHubUse = (userId: string) => limitAccount('github-budget', userId, { rpm: 1, burst: 30 });

export function limitAccount(action: string, userId: string, limit: { rpm: number; burst: number }) {
  const result = rateLimit(`${action}:account:${userId}`, limit);
  if (!result.allowed) tooManyRequests(result.resetMs, 'Too many requests. Try again shortly.');
}

const closed = () => new HttpError('applications_closed', 'Applications are closed', 403);

export interface Window {
  cycle: number;
  deadline: Date;
  /** The deadline has not passed, so RLS accepts writes. */
  open: boolean;
}

/** apply_config is the only source of the cycle and the deadline. */
export async function readWindow(tx: Tx): Promise<Window | null> {
  const rows = await tx.$queryRaw<Window[]>`SELECT cycle, deadline, now() < deadline AS open FROM apply_config`;
  return rows[0] ?? null;
}

export interface DraftFields {
  // undefined leaves the column as it is, null clears it.
  repo?: RepoRef | null;
  parts?: string | null;
  hardestProblem?: string | null;
  liveProjectUrl?: string | null;
}

/**
 * updated_at of the draft the caller loaded, or null if it loaded none. A newer
 * stored draft refuses the write. undefined skips the check.
 */
export type DraftVersion = string | null | undefined;

// The submissions columns under their Prisma names, for raw queries.
export const SUBMISSION_COLUMNS = Prisma.sql`
  s.id::text AS id, s.user_id::text AS "userId", s.cycle, s.github_login AS "githubLogin", s.github_id AS "githubId",
  s.repo_owner AS "repoOwner", s.repo_name AS "repoName", s.repo_snapshot AS "repoSnapshot", s.parts,
  s.hardest_problem AS "hardestProblem", s.live_project_url AS "liveProjectUrl", s.status, s.submitted_at AS "submittedAt", s.created_at AS "createdAt",
  s.updated_at AS "updatedAt"`;

/**
 * Creates or updates the account's draft for the current cycle, in one statement.
 * Run it inside asAccount: RLS refuses other accounts' rows, other cycles and
 * late writes. Returns the stored row.
 */
export async function saveDraft(
  tx: Tx,
  userId: string,
  fields: DraftFields,
  version?: DraftVersion,
): Promise<Submission> {
  const { repo, parts, hardestProblem, liveProjectUrl } = fields;
  let rows: Submission[];
  try {
    rows = await tx.$queryRaw<Submission[]>`
      INSERT INTO submissions AS s (user_id, cycle, repo_owner, repo_name, parts, hardest_problem, live_project_url)
      SELECT ${userId}::uuid, c.cycle, ${repo?.owner ?? null}, ${repo?.name ?? null},
             ${parts ?? null}, ${hardestProblem ?? null}, ${liveProjectUrl ?? null}
      FROM apply_config c
      ON CONFLICT (user_id, cycle) DO UPDATE SET
        repo_owner = CASE WHEN ${repo !== undefined}::boolean THEN excluded.repo_owner ELSE s.repo_owner END,
        repo_name = CASE WHEN ${repo !== undefined}::boolean THEN excluded.repo_name ELSE s.repo_name END,
        parts = CASE WHEN ${parts !== undefined}::boolean THEN excluded.parts ELSE s.parts END,
        hardest_problem = CASE WHEN ${hardestProblem !== undefined}::boolean
          THEN excluded.hardest_problem ELSE s.hardest_problem END,
        live_project_url = CASE WHEN ${liveProjectUrl !== undefined}::boolean
          THEN excluded.live_project_url ELSE s.live_project_url END
      WHERE s.status = 'draft'
        -- updated_at keeps microseconds; the version sent to clients has milliseconds.
        AND (${version === undefined}::boolean
          OR date_trunc('milliseconds', s.updated_at) <= ${version ?? null}::timestamptz)
      RETURNING ${SUBMISSION_COLUMNS}`;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      const { code, message } = (error.meta ?? {}) as { code?: string; message?: string };
      // The deadline, enforced by the insert policy.
      if (code === '42501' && message?.includes('row-level security')) throw closed();
      if (code === '23503') throw new HttpError('profile_missing', 'Sign out and sign in again', 409);
    }
    throw error;
  }
  if (rows[0]) return rows[0];
  // Nothing written: no cycle is configured, the row is no longer a draft, or it is newer than the caller's.
  if (!(await readWindow(tx))) throw closed();
  const [stored] = await tx.$queryRaw<{ status: string }[]>`
    SELECT s.status FROM submissions s JOIN apply_config c ON c.cycle = s.cycle WHERE s.user_id = ${userId}::uuid`;
  if (stored?.status === 'draft') throw new HttpError('draft_changed', 'A newer draft was saved elsewhere', 409);
  throw new HttpError('already_submitted', 'You have already submitted for this cycle', 409);
}

export function submissionId(rowId: string): string {
  return `T30-SUB-${rowId.replaceAll('-', '').slice(0, 8).toUpperCase()}`;
}

export function toSubmissionJson(row: Submission) {
  return {
    submission_id: row.status === 'submitted' ? submissionId(row.id) : null,
    cycle: row.cycle,
    status: row.status as 'draft' | 'submitted',
    repo_url: row.repoOwner && row.repoName ? `https://github.com/${row.repoOwner}/${row.repoName}` : null,
    parts: row.parts,
    hardest_problem: row.hardestProblem,
    live_project_url: row.liveProjectUrl,
    repo_snapshot: row.repoSnapshot,
    submitted_at: row.submittedAt?.toISOString() ?? null,
    updated_at: row.updatedAt.toISOString(),
  };
}
