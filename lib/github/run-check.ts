// The repository check as API routes use it: reads GITHUB_TOKEN, hides GitHub failures.
import { getEnv } from '@/lib/env';
import { checkRepo, GitHubError, type CheckOptions, type RepoCheck } from '@/lib/github/repo-check';
import type { RepoRef } from '@/lib/github/repo-url';
import { HttpError } from '@/lib/http';
import { logger } from '@/lib/logger';

const notConfigured = () => new HttpError('service_unavailable', 'Repository checks are not configured', 503);

export async function runRepoCheck(
  repo: RepoRef,
  login: string,
  requestId: string,
  options?: CheckOptions,
): Promise<RepoCheck> {
  const token = getEnv().GITHUB_TOKEN;
  if (!token) {
    logger.error('github_token_missing', { requestId });
    throw notConfigured();
  }
  try {
    return await checkRepo(repo, login, token, options);
  } catch (error) {
    if (!(error instanceof GitHubError)) throw error;
    logger.error('github_request_failed', { requestId, status: error.status });
    if (error.status === 401) throw notConfigured();
    throw new HttpError('github_unavailable', 'GitHub did not answer. Try again shortly.', 502);
  }
}
