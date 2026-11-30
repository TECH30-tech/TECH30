// The account's own view of the current cycle, for GET /api/apply/draft and the /apply page.
import { Prisma, type Submission } from '@prisma/client';
import { asAccount } from '@/lib/apply/db';
import { SUBMISSION_COLUMNS, toSubmissionJson, type Window } from '@/lib/apply/submissions';

export type SubmissionJson = ReturnType<typeof toSubmissionJson>;

export interface ApplyState {
  /** The deadline is in the future: writes are allowed. */
  open: boolean;
  cycle: number | null;
  deadline: string | null;
  submission: SubmissionJson | null;
}

// The cycle comes back under another name because the row has its own "cycle".
type Row = Omit<Window, 'cycle'> & { windowCycle: number } & (Submission | { id: null });

export function readApplyState(userId: string): Promise<ApplyState> {
  return asAccount(userId, async (tx) => {
    // One statement: the open cycle, and the account's row for it if there is one.
    const [found] = await tx.$queryRaw<Row[]>(Prisma.sql`
      SELECT c.cycle AS "windowCycle", c.deadline, now() < c.deadline AS open, ${SUBMISSION_COLUMNS}
      FROM apply_config c
      LEFT JOIN submissions s ON s.cycle = c.cycle AND s.user_id = ${userId}::uuid`);
    if (!found) return { open: false, cycle: null, deadline: null, submission: null };

    return {
      open: found.open,
      cycle: found.windowCycle,
      deadline: found.deadline.toISOString(),
      submission: found.id === null ? null : toSubmissionJson(found),
    };
  });
}
