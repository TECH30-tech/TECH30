import { defineRoute, readJson, validate } from '@/lib/http';
import { limitAccount, limitGitHubUse } from '@/lib/apply/submissions';
import { runRepoCheck } from '@/lib/github/run-check';
import { prisma } from '@/lib/prisma';
import { repoCheckSchema } from '@/lib/validations/repo-check';

export const POST = defineRoute(
  async ({ request, user, requestId }) => {
    limitAccount('repo-check', user!.id, { rpm: 10, burst: 5 });
    const { repo_url: repo } = validate(repoCheckSchema, await readJson(request, 1024));
    limitGitHubUse(user!.id);

    // The login comes from the OAuth link only; the request cannot supply one.
    // OWNER: profiles has no RLS policy for accounts.
    const profile = await prisma.profile.findUnique({
      where: { id: user!.id },
      select: { githubLogin: true },
    });
    if (!profile?.githubLogin) return { result: 'github_not_linked' as const };

    return runRepoCheck(repo, profile.githubLogin, requestId);
  },
  // The per-IP limit is generous because a campus shares addresses.
  { auth: true, rateLimit: { rpm: 120, burst: 60 } }
);
