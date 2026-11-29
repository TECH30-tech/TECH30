import { defineRoute, readJson, validate } from '@/lib/http';
import { asAccount, asOwner } from '@/lib/apply/db';
import {
  assertBeforeEnvDeadline,
  BODY_LIMIT,
  envDeadline,
  limitAccount,
  readWindow,
  saveDraft,
  toSubmissionJson,
} from '@/lib/apply/submissions';
import { draftSchema } from '@/lib/validations/apply';

// The per-IP limit is generous because a campus shares addresses.
const options = { auth: true, rateLimit: { rpm: 240, burst: 120 } } as const;

export const GET = defineRoute(async ({ user }) => {
  return asAccount(user!.id, async (tx) => {
    const window = await readWindow(tx);
    if (!window) return { open: false, cycle: null, deadline: null, submission: null };

    // OWNER: the select policy hides the account's own row after the database deadline.
    if (!window.open) await asOwner(tx);
    const row = await tx.submission.findUnique({
      where: { userId_cycle: { userId: user!.id, cycle: window.cycle } },
    });

    const env = envDeadline();
    const deadline = env && env < window.deadline ? env : window.deadline;
    return {
      open: window.open && env !== null && Date.now() < env.getTime(),
      cycle: window.cycle,
      deadline: deadline.toISOString(),
      submission: row && toSubmissionJson(row),
    };
  });
}, options);

export const PUT = defineRoute(async ({ request, user }) => {
  limitAccount('apply-draft', user!.id, { rpm: 30, burst: 10 });
  assertBeforeEnvDeadline();
  const input = validate(draftSchema, await readJson(request, BODY_LIMIT));

  return asAccount(user!.id, async (tx) => {
    const id = await saveDraft(tx, user!.id, {
      repo: input.repo_url,
      parts: input.parts,
      hardestProblem: input.hardest_problem,
    });
    return { submission: toSubmissionJson(await tx.submission.findUniqueOrThrow({ where: { id } })) };
  });
}, options);
