import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { defineRoute, notFound } from '@/lib/http';
import type { MembershipCard } from '@/types/membership';

const paramsSchema = z.object({
  id: z.string().regex(/^(T30|SLZ)-\d{6}-[A-Z0-9]{5}$/i, 'Invalid membership id'),
});

export const GET = defineRoute<MembershipCard, z.infer<typeof paramsSchema>>(
  async ({ params }) => {
    const profile = await prisma.profile.findUnique({
      where: { membershipId: params.id },
      include: { memberships: { include: { community: true } } },
    });
    if (!profile) notFound('Membership card not found');

    return {
      membership_id: profile.membershipId ?? '',
      name: profile.name ?? 'Member',
      branch: profile.branch,
      year: profile.year,
      communities: profile.memberships.map((m) => m.community.name),
      interests: profile.interests,
      avatar_url: profile.avatarUrl,
      issued_at: profile.createdAt.toISOString(),
    };
  },
  { paramsSchema, rateLimit: { rpm: 120 } }
);
