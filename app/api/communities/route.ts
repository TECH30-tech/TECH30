import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { defineRoute, readJson, validate, badRequest, forbidden } from '@/lib/http';
import type { CommunityWithMembership } from '@/types/community';

export const GET = defineRoute(
  async ({ user }) => {
    const communities = await prisma.community.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      take: 100,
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

const joinSchema = z.object({ community_id: z.string().uuid() }).strict();

export const POST = defineRoute(
  async ({ user, request }) => {
    const body = await readJson(request, 1024);
    const input = validate(joinSchema, body);

    const profile = await prisma.profile.findUnique({
      where: { id: user!.id },
      select: { status: true },
    });
    if (!profile || profile.status === 'pending') forbidden('Membership access is required');
    const community = await prisma.community.findFirst({
      where: { id: input.community_id, isActive: true },
      select: { id: true },
    });
    if (!community) badRequest('Community is unavailable');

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
