import { prisma } from '@/lib/prisma';
import { allocateMemberId } from '@/lib/member-id';
import { defineRoute, HttpError, forbidden } from '@/lib/http';
import type { MembershipCard } from '@/types/membership';

export const POST = defineRoute(
  async ({ user }) => {
    const existing = await prisma.profile.findUnique({
      where: { id: user!.id },
      include: { memberships: { include: { community: true } } },
    });
    if (!existing) {
      throw new HttpError('not_found', 'Profile not found', 404);
    }
    if (existing.status === 'pending') forbidden('Membership access is required');

    const membershipId = await allocateMemberId(user!.id);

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
