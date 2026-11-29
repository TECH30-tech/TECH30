import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export type Tx = Prisma.TransactionClient;

/**
 * A transaction that starts as the signed-in account (role `authenticated`), so
 * the policies in supabase/submissions_rls.sql apply, as they would through the
 * Supabase Data API. userId must come from the verified session.
 */
export function asAccount<T>(userId: string, run: (tx: Tx) => Promise<T>): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      const claims = JSON.stringify({ sub: userId, role: 'authenticated' });
      await tx.$queryRaw`SELECT set_config('request.jwt.claims', ${claims}, true)`;
      await tx.$executeRawUnsafe('SET LOCAL ROLE authenticated');
      return run(tx);
    },
    // Room for a cold connection and a distant database.
    { maxWait: 10_000, timeout: 15_000 },
  );
}

/**
 * Leaves the account role for the rest of the transaction: back to the table
 * owner, which bypasses RLS. Every call needs a reason at the call site.
 */
export async function asOwner(tx: Tx): Promise<void> {
  await tx.$executeRawUnsafe('RESET ROLE');
}
