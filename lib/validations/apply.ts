import { z } from 'zod';
import { repoCheckSchema } from '@/lib/validations/repo-check';

export const ANSWER_MIN = 150;
export const ANSWER_MAX = 400;

// Characters are code points, as Postgres counts them. Surrounding space is not counted.
const length = (value: string) => [...value].length;
const answer = z
  .string()
  .transform((value) => value.replace(/\r\n/g, '\n').trim())
  .refine((value) => value.isWellFormed() && !value.includes('\u0000'), 'Remove unsupported characters')
  .refine((value) => length(value) <= ANSWER_MAX, `Use at most ${ANSWER_MAX} characters`);

const finalAnswer = answer.refine((value) => length(value) >= ANSWER_MIN, `Write at least ${ANSWER_MIN} characters`);

const repoUrl = repoCheckSchema.shape.repo_url;
// '' and null clear a draft field; a missing key leaves it as it is.
const clearable = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (typeof value === 'string' && !value.trim() ? null : value), schema.nullable()).optional();

// Unknown keys (stats, status, cycle, github_login, …) are stripped by both schemas.
export const draftSchema = z.object({
  repo_url: clearable(repoUrl),
  parts: clearable(answer),
  hardest_problem: clearable(answer),
});

export const submitSchema = z.object({
  repo_url: repoUrl,
  parts: finalAnswer,
  hardest_problem: finalAnswer,
});

export type DraftInput = z.infer<typeof draftSchema>;
