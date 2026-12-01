import { z } from 'zod';
import { ANSWER_MAX, ANSWER_MIN, normalizeAnswer } from '@/lib/apply/limits';
import { repoCheckSchema } from '@/lib/validations/repo-check';

// Characters are code points, as Postgres counts them. Surrounding space is not counted.
const length = (value: string) => [...value].length;
const answer = z
  .string()
  .transform(normalizeAnswer)
  .refine((value) => value.isWellFormed() && !value.includes('\u0000'), 'Remove unsupported characters')
  .refine((value) => length(value) <= ANSWER_MAX, `Use at most ${ANSWER_MAX} characters`);

const finalAnswer = answer.refine((value) => length(value) >= ANSWER_MIN, `Write at least ${ANSWER_MIN} characters`);

const repoUrl = repoCheckSchema.shape.repo_url;
const HTTPS = 'Use an HTTPS link';
// Exported so the form's autosave can leave out what this would refuse.
export const liveProjectUrl = z.string().trim().max(2048).url(HTTPS).refine((value) => value.startsWith('https://'), HTTPS);
// '' and null clear a draft field; a missing key leaves it as it is.
const clearable = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (typeof value === 'string' && !value.trim() ? null : value), schema.nullable()).optional();

// Unknown keys (stats, status, cycle, github_login, …) are stripped by both schemas.
export const draftSchema = z.object({
  repo_url: clearable(repoUrl),
  live_project_url: clearable(liveProjectUrl),
  parts: clearable(answer),
  hardest_problem: clearable(answer),
  // updated_at of the draft the page loaded; null when it loaded none. Missing skips the check.
  version: z.iso.datetime({ offset: true }).nullable().optional(),
});

export const submitSchema = z.object({
  repo_url: repoUrl,
  live_project_url: clearable(liveProjectUrl),
  parts: finalAnswer,
  hardest_problem: finalAnswer,
});

export type DraftInput = z.infer<typeof draftSchema>;
