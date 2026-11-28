import { customAlphabet } from 'nanoid';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { defineRoute, HttpError } from '@/lib/http';
import { MEMBERSHIP_ID_PREFIX } from '@/lib/constants';
import type { MembershipCard } from '@/types/membership';

const nano = customAlphabet('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 5);
const MAX_ATTEMPTS = 5;

function buildMembershipId(): string {
  const now = new Date();
  const yyyymm = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  return `${MEMBERSHIP_ID_PREFIX}-${yyyymm}-${nano()}`;
}

export const POST = defineRoute(
  async ({ user }) => {
    const existing = await prisma.profile.findUnique({
      where: { id: user!.id },
      include: { memberships: { include: { community: true } } },
    });
    if (!existing) {
      throw new HttpError('not_found', 'Profile not found', 404);
    }

    let membershipId = existing.membershipId;
    if (!membershipId) {
      for (let attempt = 0; attempt < MAX_ATTEMPTS && !membershipId; attempt++) {
        const candidate = buildMembershipId();
        try {
          const updated = await prisma.profile.update({
            where: { id: user!.id },
            data: { membershipId: candidate },
          });
          membershipId = updated.membershipId;
        } catch (err) {
          // Unique violation on membership_id → try a new candidate.
          if (
            err instanceof Prisma.PrismaClientKnownRequestError &&
            err.code === 'P2002'
          ) {
            continue;
          }
          throw err;
        }
      }
      if (!membershipId) {
        throw new HttpError('internal_error', 'Failed to allocate membership id', 500);
      }
    }

    const card: MembershipCard = {
      membership_id: membershipId,
      name: existing.name ?? existing.email ?? 'Member',
      branch: existing.branch,
      year: existing.year,
      communities: existing.memberships.map((m) => m.community.name),
      interests: existing.interests,
      avatar_url: existing.avatarUrl,
      issued_at: existing.createdAt.toISOString(),
    };
    return card;
  },
  { auth: true, rateLimit: { rpm: 5, burst: 5 } }
);
