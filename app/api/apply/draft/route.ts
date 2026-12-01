import { defineRoute, readJson, validate } from '@/lib/http';
import { asAccount } from '@/lib/apply/db';
import { readApplyState } from '@/lib/apply/state';
import {
  BODY_LIMIT,
  limitAccount,
  saveDraft,
  toSubmissionJson,
} from '@/lib/apply/submissions';
import { draftSchema } from '@/lib/validations/apply';

// The per-IP limit is generous because a campus shares addresses.
const options = { auth: true, rateLimit: { rpm: 240, burst: 120 } } as const;

export const GET = defineRoute(({ user }) => readApplyState(user!.id), options);

export const PUT = defineRoute(async ({ request, user }) => {
  limitAccount('apply-draft', user!.id, { rpm: 30, burst: 10 });
  const input = validate(draftSchema, await readJson(request, BODY_LIMIT));

  return asAccount(user!.id, async (tx) => {
    const row = await saveDraft(tx, user!.id, {
      repo: input.repo_url,
      parts: input.parts,
      hardestProblem: input.hardest_problem,
      liveProjectUrl: input.live_project_url,
    }, input.version);
    return { submission: toSubmissionJson(row) };
  });
}, options);
