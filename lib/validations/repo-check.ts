import { z } from 'zod';
import { parseRepoUrl } from '@/lib/github/repo-url';

export const repoCheckSchema = z.object({
  repo_url: z
    .string()
    .trim()
    .transform((value, ctx) => {
      const repo = parseRepoUrl(value);
      if (repo) return repo;
      ctx.addIssue({ code: 'custom', message: 'Enter a repository URL like github.com/owner/repo' });
      return z.NEVER;
    }),
});
