import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { defineRoute, notFound, readJson, validate } from '@/lib/http';
import { profileSchema } from '@/lib/validations/profile';
import { revalidateTag } from 'next/cache';
import type { MembershipCard } from '@/types/membership';
import { toProfileJson } from '@/lib/profile';

export const GET = defineRoute(
  async ({ user }) => {
    const profile = await prisma.profile.findUnique({
      where: { id: user!.id },
      include: {
        memberships: { include: { community: true } },
      },
    });
    if (!profile) notFound('Profile not found');

    const communities = profile.memberships.map(({ community: c }) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
      icon_url: c.iconUrl,
      product_url: c.productUrl,
      is_active: c.isActive,
    }));

    const membership: MembershipCard | null = profile.memberId
      ? {
          membership_id: profile.memberId,
          name: profile.name ?? user!.email ?? 'Member',
          branch: profile.branch,
          year: profile.year,
          communities: communities.map((c) => c.name),
          interests: profile.interests,
          avatar_url: profile.avatarUrl,
          issued_at: profile.createdAt.toISOString(),
        }
      : null;

    return {
      profile: toProfileJson(profile),
      communities,
      membership,
    };
  },
  { auth: true }
);

export const PATCH = defineRoute(
  async ({ user, request }) => {
    const body = await readJson(request);
    const input = validate(profileSchema, body);

    // Only update the fields that were actually sent. This keeps autosave
    // from nulling out fields the user is not currently editing.
    const data: Prisma.ProfileUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.branch !== undefined) data.branch = input.branch;
    if (input.year !== undefined) data.year = input.year;
    if (input.role !== undefined) data.role = input.role;
    if (input.interests !== undefined) data.interests = input.interests;
    if (input.headline !== undefined) data.headline = input.headline;
    if (input.bio !== undefined) data.bio = input.bio;
    if (input.links !== undefined) data.links = input.links;
    if (input.custom_sigil !== undefined) data.customSigil = input.custom_sigil;
    if (input.resume_url !== undefined) data.resumeUrl = input.resume_url;

    const updated = await prisma.profile.update({
      where: { id: user!.id },
      data,
    });

    revalidateTag('members', { expire: 0 });
    revalidateTag('leaderboard', { expire: 0 });

    return toProfileJson(updated);
  },
  { auth: true, rateLimit: { rpm: 20 } }
);
