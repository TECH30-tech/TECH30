import { Prisma } from '@prisma/client';
import { defineRoute, HttpError, readJson, validate } from '@/lib/http';
import { asAccount, asOwner } from '@/lib/apply/db';
import {
  BODY_LIMIT,
  limitAccount,
  limitGitHubUse,
  saveDraft,
  toSubmissionJson,
} from '@/lib/apply/submissions';
import type { RepoCheck } from '@/lib/github/repo-check';
import { runRepoCheck } from '@/lib/github/run-check';
import { prisma } from '@/lib/prisma';
import { submitSchema } from '@/lib/validations/apply';

type Failed = Exclude<RepoCheck['result'], 'verified'>;

const FAILURES: Record<Failed, [code: string, status: number, message: string]> = {
  not_found: ['repo_not_found', 422, 'Repository not found, or it is private'],
  private: ['repo_private', 422, 'The repository must be public'],
  not_contributor: ['not_contributor', 422, 'Your GitHub account has no commits in this repository'],
  checking: ['repo_checking', 503, 'GitHub is still preparing statistics. Try again shortly.'],
  rate_limited: ['github_rate_limited', 503, 'GitHub is busy. Try again later.'],
};

function isTakenAccount(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002' &&
    /github_(login|id)/.test(String(error.meta?.target))
  );
}

export const POST = defineRoute(
  async ({ request, user, requestId }) => {
    const userId = user!.id;
    limitAccount('apply-submit', userId, { rpm: 5, burst: 3 });
    const input = validate(submitSchema, await readJson(request, BODY_LIMIT));
    const fields = { repo: input.repo_url, parts: input.parts, hardestProblem: input.hardest_problem, liveProjectUrl: input.live_project_url };

    // Saving first lets RLS refuse a late or repeated submit before any GitHub call,
    // and keeps the member's text if the repository check fails.
    await asAccount(userId, (tx) => saveDraft(tx, userId, fields));

    // OWNER: profiles has no RLS policy for accounts.
    const profile = await prisma.profile.findUnique({
      where: { id: userId },
      select: { githubLogin: true, githubId: true },
    });
    const { githubLogin, githubId } = profile ?? {};
    if (!githubLogin || !githubId) throw new HttpError('github_not_linked', 'Link your GitHub account first', 403);

    limitGitHubUse(userId);
    const check = await runRepoCheck(input.repo_url, githubLogin, requestId, { fresh: true });
    if (check.result !== 'verified') {
      const [code, status, message] = FAILURES[check.result];
      throw new HttpError(code, message, status, 'retry_after' in check ? { retry_after: check.retry_after } : undefined);
    }
    try {
      return await asAccount(userId, async (tx) => {
        // RLS again at write time, so a deadline that passed during the GitHub check
        // still refuses. This also locks the row until commit.
        const { id } = await saveDraft(tx, userId, { ...fields, repo: check.repo });
        // OWNER: status, submitted_at, the GitHub account and repo_snapshot are not writable by accounts.
        await asOwner(tx);
        const row = await tx.submission.update({
          where: { id, userId, status: 'draft' },
          data: {
            status: 'submitted',
            submittedAt: new Date(),
            githubLogin,
            githubId,
            repoSnapshot: {
              checked_at: new Date().toISOString(),
              github_login: githubLogin,
              github_id: githubId,
              repo: { owner: check.repo.owner, name: check.repo.name },
              repo_owner: check.repo.owner,
              is_fork: check.is_fork,
              stats: check.stats,
            },
          },
        });
        return { submission: toSubmissionJson(row) };
      });
    } catch (error) {
      if (isTakenAccount(error)) {
        throw new HttpError('github_already_used', 'This GitHub account already has a submission for this cycle', 409);
      }
      throw error;
    }
  },
  { auth: true, rateLimit: { rpm: 60, burst: 30 } }
);
