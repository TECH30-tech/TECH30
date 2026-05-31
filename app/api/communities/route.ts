import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { defineRoute, validate } from '@/lib/http';
import type { CommunityWithMembership } from '@/types/community';

export const GET = defineRoute(
  async ({ user }) => {
    const communities = await prisma.community.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
    });

    let joined = new Set<string>();
    if (user) {
      const memberships = await prisma.communityMember.findMany({
        where: { userId: user.id },
        select: { communityId: true },
      });
      joined = new Set(memberships.map((m) => m.communityId));
    }

    const result: CommunityWithMembership[] = communities.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug as CommunityWithMembership['slug'],
      description: c.description,
      icon_url: c.iconUrl,
      product_url: c.productUrl,
      is_active: c.isActive,
      is_member: joined.has(c.id),
    }));

    return result;
  },
  { auth: 'optional' }
);

const joinSchema = z.object({ community_id: z.string().uuid() });

export const POST = defineRoute(
  async ({ user, request }) => {
    const body = await request.json().catch(() => null);
    const input = validate(joinSchema, body);

    await prisma.communityMember.upsert({
      where: {
        userId_communityId: {
          userId: user!.id,
          communityId: input.community_id,
        },
      },
      update: {},
      create: { userId: user!.id, communityId: input.community_id },
    });

    return { joined: true };
  },
  { auth: true, rateLimit: { rpm: 30 } }
);
