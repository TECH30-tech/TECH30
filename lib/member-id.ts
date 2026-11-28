import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { hashStr } from '@/app/lib/utils';
import { MEMBERSHIP_ID_PREFIX } from '@/lib/constants';

const MAX_ATTEMPTS = 5;

export function buildMemberId(userId: string, attempt = 0): string {
  const input = attempt === 0 ? userId : `${userId}:${attempt}`;
  const h = hashStr(input);
  const hex = h.toString(16).toUpperCase().padStart(8, '0');
  const number = 1000 + (h % 9000);
  return `${MEMBERSHIP_ID_PREFIX}-${hex.slice(0, 4)}-${number}`;
}

export async function allocateMemberId(userId: string): Promise<string> {
  const existing = await prisma.profile.findUnique({
    where: { id: userId },
    select: { memberId: true },
  });
  if (existing?.memberId) return existing.memberId;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const candidate = buildMemberId(userId, attempt);
    try {
      const updated = await prisma.profile.update({
        where: { id: userId },
        data: { memberId: candidate },
      });
      return updated.memberId!;
    } catch (err) {
      // Unique violation on member_id → try the next candidate.
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        continue;
      }
      throw err;
    }
  }

  throw new Error('Failed to allocate member id');
}
