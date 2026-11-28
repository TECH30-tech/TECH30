import { MemberStatus, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getMonthStartAsiaKolkata } from '@/lib/points';

export type LeaderboardPeriod = 'all' | 'month';

export interface LeaderboardPointsRow {
  userId: string;
  points: number;
}

const APPROVED_STATUSES: MemberStatus[] = [MemberStatus.member, MemberStatus.probationary];

async function approvedUserIds(): Promise<string[]> {
  const rows = await prisma.profile.findMany({
    where: { status: { in: APPROVED_STATUSES } },
    select: { id: true },
  });
  return rows.map((r) => r.id);
}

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
  const ids = await approvedUserIds();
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
  const ids = await approvedUserIds();
  if (ids.length === 0) return 0;

  const aggregated = await prisma.activityLog.groupBy({
    by: ['userId'],
    where: activityLogWhere(period, { userId: { in: ids } }),
    _sum: { points: true },
    having: { points: { _sum: { gt: points } } },
  });

  return aggregated.length;
}
