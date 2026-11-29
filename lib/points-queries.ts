import { MemberStatus, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getMonthStartAsiaKolkata } from '@/lib/points';
import { unstable_cache } from 'next/cache';

export type LeaderboardPeriod = 'all' | 'month';

export interface LeaderboardPointsRow {
  userId: string;
  points: number;
}

export interface LeaderboardEntry {
  userId: string;
  memberId: string | null;
  name: string | null;
  avatarUrl: string | null;
  customSigil: boolean[];
  branch: string | null;
  year: number | null;
  status: MemberStatus;
  points: number;
}

const APPROVED_STATUSES: MemberStatus[] = [MemberStatus.member, MemberStatus.probationary];

const profileSelect = {
  id: true,
  memberId: true,
  name: true,
  avatarUrl: true,
  customSigil: true,
  branch: true,
  year: true,
  status: true,
} as const;

type ProfileSelect = Prisma.ProfileGetPayload<{ select: typeof profileSelect }>;

function toEntry(profile: ProfileSelect | undefined, points: number): LeaderboardEntry | null {
  if (!profile) return null;
  return {
    userId: profile.id,
    memberId: profile.memberId,
    name: profile.name,
    avatarUrl: profile.avatarUrl,
    customSigil: profile.customSigil,
    branch: profile.branch,
    year: profile.year,
    status: profile.status,
    points,
  };
}

async function approvedUserIds(): Promise<string[]> {
  const rows = await prisma.profile.findMany({
    where: { status: { in: APPROVED_STATUSES } },
    select: { id: true },
  });
  return rows.map((r) => r.id);
}

const approvedUserIdsCached = unstable_cache(approvedUserIds, ['approved-user-ids'], {
  revalidate: 60,
  tags: ['leaderboard', 'members'],
});

function activityLogWhere(
  period: LeaderboardPeriod,
  extra: Prisma.ActivityLogWhereInput = {}
): Prisma.ActivityLogWhereInput {
  const base: Prisma.ActivityLogWhereInput = {
    action: 'points_awarded',
    ...extra,
  };

  if (period === 'month') {
    base.createdAt = { gte: getMonthStartAsiaKolkata() };
  }

  return base;
}

/**
 * Return the top N users by summed points for the given period.
 * Only approved users (member / probationary) are considered.
 */
export async function getLeaderboardRows(
  period: LeaderboardPeriod,
  take: number
): Promise<LeaderboardPointsRow[]> {
  const ids = await approvedUserIdsCached();
  if (ids.length === 0) return [];

  const aggregated = await prisma.activityLog.groupBy({
    by: ['userId'],
    where: activityLogWhere(period, { userId: { in: ids } }),
    _sum: { points: true },
    orderBy: { _sum: { points: 'desc' } },
    take,
  });

  return aggregated
    .filter((a) => (a._sum.points ?? 0) !== 0)
    .map((a) => ({ userId: a.userId, points: a._sum.points ?? 0 }));
}

async function getLeaderboardEntriesRaw(
  period: LeaderboardPeriod,
  take: number
): Promise<LeaderboardEntry[]> {
  const ids = await approvedUserIdsCached();
  if (ids.length === 0) return [];

  const [aggregated, profiles] = await Promise.all([
    prisma.activityLog.groupBy({
      by: ['userId'],
      where: activityLogWhere(period, { userId: { in: ids } }),
      _sum: { points: true },
      orderBy: { _sum: { points: 'desc' } },
      take,
    }),
    prisma.profile.findMany({
      where: { status: { in: APPROVED_STATUSES } },
      select: profileSelect,
    }),
  ]);

  const byId = new Map(profiles.map((p) => [p.id, p]));

  return aggregated
    .filter((a) => (a._sum.points ?? 0) !== 0)
    .map((a) => toEntry(byId.get(a.userId), a._sum.points ?? 0))
    .filter((e): e is LeaderboardEntry => e !== null);
}

export const getLeaderboardEntries = unstable_cache(getLeaderboardEntriesRaw, ['leaderboard-entries'], {
  revalidate: 60,
  tags: ['leaderboard'],
});

/**
 * Sum of points for a single user in the given period.
 * Returns 0 for pending users or users with no entries.
 */
export async function getUserPoints(
  userId: string,
  period: LeaderboardPeriod
): Promise<number> {
  const profile = await prisma.profile.findUnique({
    where: { id: userId },
    select: { status: true },
  });

  if (!profile || !APPROVED_STATUSES.includes(profile.status)) {
    return 0;
  }

  const aggregate = await prisma.activityLog.aggregate({
    _sum: { points: true },
    where: activityLogWhere(period, { userId }),
  });

  return aggregate._sum.points ?? 0;
}

/**
 * Number of approved users with a strictly higher point total in the period.
 */
export async function countHigherScores(
  points: number,
  period: LeaderboardPeriod
): Promise<number> {
  const ids = await approvedUserIdsCached();
  if (ids.length === 0) return 0;

  const aggregated = await prisma.activityLog.groupBy({
    by: ['userId'],
    where: activityLogWhere(period, { userId: { in: ids } }),
    _sum: { points: true },
    having: { points: { _sum: { gt: points } } },
  });

  return aggregated.length;
}
