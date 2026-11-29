import { Prisma, type Submission } from '@prisma/client';
import type { Tx } from '@/lib/apply/db';
import { getEnv } from '@/lib/env';
import type { RepoRef } from '@/lib/github/repo-url';
import { HttpError } from '@/lib/http';
import { logger } from '@/lib/logger';
import { rateLimit } from '@/lib/rate-limit';

export const BODY_LIMIT = 16 * 1024;

// Repo checks and submits share the server's GitHub quota (5,000 calls an hour,
// up to 8 per check): 30 at once, then one a minute for each account.
export const limitGitHubUse = (userId: string) => limitAccount('github-budget', userId, { rpm: 1, burst: 30 });

export function limitAccount(action: string, userId: string, limit: { rpm: number; burst: number }) {
  if (!rateLimit(`${action}:account:${userId}`, limit).allowed) {
    throw new HttpError('rate_limited', 'Too many requests. Try again shortly.', 429);
  }
}

/** SUBMISSION_DEADLINE, or null when it is missing or not a timestamp with an offset. */
export function envDeadline(): Date | null {
  const value = getEnv().SUBMISSION_DEADLINE;
  if (!value || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(value)) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

const closed = () => new HttpError('applications_closed', 'Applications are closed', 403);

/** The half of the deadline that RLS cannot see. The other half is apply_config. */
export function assertBeforeEnvDeadline(): void {
  const deadline = envDeadline();
  if (!deadline) {
    logger.error('submission_deadline_invalid');
    throw new HttpError('service_unavailable', 'Applications are not configured', 503);
  }
  if (Date.now() >= deadline.getTime()) throw closed();
}

export interface Window {
  cycle: number;
  deadline: Date;
  /** The database deadline has not passed, so RLS lets the account in. */
  open: boolean;
}

/** The current cycle comes from apply_config, never from the request. */
export async function readWindow(tx: Tx): Promise<Window | null> {
  const rows = await tx.$queryRaw<Window[]>`SELECT cycle, deadline, now() < deadline AS open FROM apply_config`;
  return rows[0] ?? null;
}

export interface DraftFields {
  // undefined leaves the column as it is, null clears it.
  repo?: RepoRef | null;
  parts?: string | null;
  hardestProblem?: string | null;
}

/**
 * Creates or updates the account's draft for the current cycle. Run it inside
 * asAccount: RLS refuses other accounts' rows, other cycles and late writes.
 * Returns the row id.
 */
export async function saveDraft(tx: Tx, userId: string, fields: DraftFields): Promise<string> {
  const window = await readWindow(tx);
  if (!window) throw closed();
  const { repo, parts, hardestProblem } = fields;
  let rows: { id: string }[];
  try {
    rows = await tx.$queryRaw<{ id: string }[]>`
      INSERT INTO submissions (user_id, cycle, repo_owner, repo_name, parts, hardest_problem)
      VALUES (${userId}::uuid, ${window.cycle}::int, ${repo?.owner ?? null}, ${repo?.name ?? null},
              ${parts ?? null}, ${hardestProblem ?? null})
      ON CONFLICT (user_id, cycle) DO UPDATE SET
        repo_owner = CASE WHEN ${repo !== undefined}::boolean THEN excluded.repo_owner ELSE submissions.repo_owner END,
        repo_name = CASE WHEN ${repo !== undefined}::boolean THEN excluded.repo_name ELSE submissions.repo_name END,
        parts = CASE WHEN ${parts !== undefined}::boolean THEN excluded.parts ELSE submissions.parts END,
        hardest_problem = CASE WHEN ${hardestProblem !== undefined}::boolean
          THEN excluded.hardest_problem ELSE submissions.hardest_problem END
      WHERE submissions.status = 'draft'
      RETURNING id::text AS id`;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      const { code, message } = (error.meta ?? {}) as { code?: string; message?: string };
      // The database deadline, enforced by the insert policy.
      if (code === '42501' && message?.includes('row-level security')) throw closed();
      if (code === '23503') throw new HttpError('profile_missing', 'Sign out and sign in again', 409);
    }
    throw error;
  }
  // No row back: it exists and is no longer a draft.
  if (!rows[0]) throw new HttpError('already_submitted', 'You have already submitted for this cycle', 409);
  return rows[0].id;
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
    repo_snapshot: row.repoSnapshot,
    submitted_at: row.submittedAt?.toISOString() ?? null,
    updated_at: row.updatedAt.toISOString(),
  };
}
