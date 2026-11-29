import { defineRoute, HttpError, readJson, validate } from '@/lib/http';
import { getEnv } from '@/lib/env';
import { checkRepo, GitHubError } from '@/lib/github/repo-check';
import { logger } from '@/lib/logger';
import { prisma } from '@/lib/prisma';
import { rateLimit } from '@/lib/rate-limit';
import { repoCheckSchema } from '@/lib/validations/repo-check';

export const POST = defineRoute(
  async ({ request, user, requestId }) => {
    if (!rateLimit(`repo-check:account:${user!.id}`, { rpm: 10, burst: 5 }).allowed) {
      throw new HttpError('rate_limited', 'Too many repository checks. Try again shortly.', 429);
    }
    const { repo_url: repo } = validate(repoCheckSchema, await readJson(request, 1024));

    // The login comes from the OAuth link only; the request cannot supply one.
    const profile = await prisma.profile.findUnique({
      where: { id: user!.id },
      select: { githubLogin: true },
    });
    if (!profile?.githubLogin) return { result: 'github_not_linked' as const };

    const token = getEnv().GITHUB_TOKEN;
    if (!token) {
      logger.error('github_token_missing', { requestId });
      throw new HttpError('service_unavailable', 'Repository checks are not configured', 503);
    }

    try {
      return await checkRepo(repo, profile.githubLogin, token);
    } catch (error) {
      if (!(error instanceof GitHubError)) throw error;
      logger.error('github_request_failed', { requestId, status: error.status });
      if (error.status === 401) {
        throw new HttpError('service_unavailable', 'Repository checks are not configured', 503);
      }
      throw new HttpError('github_unavailable', 'GitHub did not answer. Try again shortly.', 502);
    }
  },
  // The per-IP limit is generous because a campus shares addresses.
  { auth: true, rateLimit: { rpm: 120, burst: 60 } }
);
