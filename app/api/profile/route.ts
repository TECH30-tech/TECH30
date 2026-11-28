import { prisma } from '@/lib/prisma';
import { defineRoute, notFound, validate } from '@/lib/http';
import { profileSchema } from '@/lib/validations/profile';
import type { MembershipCard } from '@/types/membership';

export const GET = defineRoute(
  async ({ user }) => {
    const profile = await prisma.profile.findUnique({
      where: { id: user!.id },
      include: {
        memberships: { include: { community: true } },
      },
    });
    if (!profile) notFound('Profile not found');

    const communities = profile.memberships.map((m) => m.community);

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
      profile: {
        id: profile.id,
        name: profile.name,
        email: profile.email,
        branch: profile.branch,
        year: profile.year,
        role: profile.role,
        interests: profile.interests,
        avatar_url: profile.avatarUrl,
        membership_id: profile.memberId,
        cohort: profile.cohort,
        headline: profile.headline,
        bio: profile.bio,
        links: profile.links,
        custom_sigil: profile.customSigil,
        status: profile.status,
        is_admin: profile.isAdmin,
        created_at: profile.createdAt.toISOString(),
        updated_at: profile.updatedAt.toISOString(),
      },
      communities,
      membership,
    };
  },
  { auth: true }
);

export const PATCH = defineRoute(
  async ({ user, request }) => {
    const body = await request.json().catch(() => null);
    const input = validate(profileSchema, body);

    const updated = await prisma.profile.update({
      where: { id: user!.id },
      data: {
        name: input.name,
        branch: input.branch ?? null,
        year: input.year ?? null,
        role: input.role ?? null,
        interests: input.interests ?? [],
        headline: input.headline ?? null,
        bio: input.bio ?? null,
        links: input.links ?? [],
        customSigil: input.custom_sigil ?? [],
      },
    });

    return {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      branch: updated.branch,
      year: updated.year,
      role: updated.role,
      interests: updated.interests,
      avatar_url: updated.avatarUrl,
      membership_id: updated.memberId,
      cohort: updated.cohort,
      headline: updated.headline,
      bio: updated.bio,
      links: updated.links,
      custom_sigil: updated.customSigil,
      status: updated.status,
      is_admin: updated.isAdmin,
      created_at: updated.createdAt.toISOString(),
      updated_at: updated.updatedAt.toISOString(),
    };
  },
  { auth: true, rateLimit: { rpm: 20 } }
);
