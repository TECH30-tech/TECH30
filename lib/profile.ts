import type { Profile } from '@prisma/client';

/** snake_case JSON for the signed-in user's own profile (never public). */
export function toProfileJson(p: Profile) {
  return {
    id: p.id,
    name: p.name,
    email: p.email,
    branch: p.branch,
    year: p.year,
    role: p.role,
    interests: p.interests,
    avatar_url: p.avatarUrl,
    membership_id: p.memberId,
    cohort: p.cohort,
    headline: p.headline,
    bio: p.bio,
    links: p.links,
    custom_sigil: p.customSigil,
    resume_url: p.resumeUrl,
    status: p.status,
    is_admin: p.isAdmin,
    created_at: p.createdAt.toISOString(),
    updated_at: p.updatedAt.toISOString(),
  };
}

export type ProfileJson = ReturnType<typeof toProfileJson>;
