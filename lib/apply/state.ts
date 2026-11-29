// The account's own view of the current cycle, for GET /api/apply/draft and the /apply page.
import { asAccount, asOwner } from '@/lib/apply/db';
import { envDeadline, readWindow, toSubmissionJson } from '@/lib/apply/submissions';

export type SubmissionJson = ReturnType<typeof toSubmissionJson>;

export interface ApplyState {
  /** Writes are allowed now: both deadlines are in the future. */
  open: boolean;
  cycle: number | null;
  deadline: string | null;
  submission: SubmissionJson | null;
}

export function readApplyState(userId: string): Promise<ApplyState> {
  return asAccount(userId, async (tx) => {
    const window = await readWindow(tx);
    if (!window) return { open: false, cycle: null, deadline: null, submission: null };

    // OWNER: the select policy hides the account's own row after the database deadline.
    if (!window.open) await asOwner(tx);
    const row = await tx.submission.findUnique({ where: { userId_cycle: { userId, cycle: window.cycle } } });

    const env = envDeadline();
    const deadline = env && env < window.deadline ? env : window.deadline;
    return {
      open: window.open && env !== null && Date.now() < env.getTime(),
      cycle: window.cycle,
      deadline: deadline.toISOString(),
      submission: row && toSubmissionJson(row),
    };
  });
}
