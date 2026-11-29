import { MemberStatus, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { defineRoute, validate, badRequest } from '@/lib/http';
import { rankWithTies } from '@/lib/points';
import { getLeaderboardRows, type LeaderboardPeriod } from '@/lib/points-queries';
import { z } from 'zod';

interface LeaderboardRow {
  member_id: string | null;
  name: string | null;
  avatar_url: string | null;
  branch: string | null;
  year: number | null;
  status: MemberStatus;
  points: number;
  rank: number;
}

const querySchema = z.object({
  community: z.string().trim().min(1).max(80).regex(/^[a-z0-9-]+$/i).optional(),
  period: z.enum(['all', 'month']).default('all'),
}).strict();

const profileSelect = {
  id: true,
  memberId: true,
  name: true,
  avatarUrl: true,
  branch: true,
  year: true,
  status: true,
} as const;

type ProfileSelect = Prisma.ProfileGetPayload<{ select: typeof profileSelect }>;

export const GET = defineRoute(async ({ request }) => {
  const { searchParams } = new URL(request.url);
  if ([...searchParams.keys()].some((key) => searchParams.getAll(key).length > 1)) {
    badRequest('Query parameters must not be repeated');
  }
  const { community: communitySlug, period } = validate(
    querySchema,
    Object.fromEntries(searchParams)
  );

  let rows: LeaderboardRow[] = [];

  if (communitySlug) {
    // Legacy community-scoped path: keep the original behaviour for any
    // callers still passing ?community=. Communities are hidden from the UI
    // and no new community scores are written, so this reads cached totals.
    const scores = await prisma.leaderboardScore.findMany({
      where: {
        community: { slug: communitySlug },
        user: { status: { in: [MemberStatus.member, MemberStatus.probationary] } },
      },
      include: { user: { select: profileSelect } },
      orderBy: { totalPoints: 'desc' },
      take: 20,
    });

    const unsorted = scores
      .filter((s) => s.totalPoints !== 0)
      .map((s) => rowFromProfile(s.user, s.totalPoints))
      .filter((r): r is LeaderboardRow => r !== null);

    rows = rankWithTies(unsorted);
  } else {
    const pointsRows = await getLeaderboardRows(period as LeaderboardPeriod, 50);
    if (pointsRows.length > 0) {
      const profiles = await prisma.profile.findMany({
        where: {
          id: { in: pointsRows.map((r) => r.userId) },
          status: { in: [MemberStatus.member, MemberStatus.probationary] },
        },
        select: profileSelect,
      });
      const byId = new Map(profiles.map((p) => [p.id, p]));

      const unsorted = pointsRows
        .map((r) => rowFromProfile(byId.get(r.userId)!, r.points))
        .filter((r): r is LeaderboardRow => r !== null);

      rows = rankWithTies(unsorted);
    }
  }

  return rows;
});

function rowFromProfile(profile: ProfileSelect | undefined, points: number): LeaderboardRow | null {
  if (!profile) return null;
  return {
    member_id: profile.memberId ?? null,
    name: profile.name ?? null,
    avatar_url: profile.avatarUrl ?? null,
    branch: profile.branch ?? null,
    year: profile.year ?? null,
    status: profile.status,
    points,
    rank: 0, // filled by rankWithTies
  };
}
