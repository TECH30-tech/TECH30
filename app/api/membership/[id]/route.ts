import { z } from 'zod';
import { MemberStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { defineRoute, notFound } from '@/lib/http';
import type { MembershipCard } from '@/types/membership';

const paramsSchema = z.object({
  // Supports the legacy T30-YYYYMM-NNNNN ids and the current T30-XXXX-NNNN format.
  id: z.string().regex(/^(T30|SLZ)-(\d{6}-[A-Z0-9]{5}|[A-Z0-9]{4}-\d{4})$/i, 'Invalid membership id'),
});

export const GET = defineRoute<MembershipCard, z.infer<typeof paramsSchema>>(
  async ({ params }) => {
    const profile = await prisma.profile.findFirst({
      where: {
        memberId: params.id,
        status: { in: [MemberStatus.member, MemberStatus.probationary] },
      },
      include: { memberships: { include: { community: true } } },
    });
    if (!profile) notFound('Membership card not found');

    return {
      membership_id: profile.memberId ?? '',
      name: profile.name ?? 'Member',
      branch: profile.branch,
      year: profile.year,
      communities: profile.memberships.map((m) => m.community.name),
      interests: profile.interests,
      avatar_url: profile.avatarUrl,
      issued_at: profile.createdAt.toISOString(),
    };
  },
  { paramsSchema, rateLimitKey: '/api/membership/:id', rateLimit: { rpm: 120 } }
);
