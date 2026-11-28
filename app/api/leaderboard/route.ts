import { MemberStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { defineRoute } from '@/lib/http';

interface LeaderboardRow {
  user_id: string;
  name: string | null;
  total_points: number;
  rank: number;
}

export const GET = defineRoute(async ({ request }) => {
  const { searchParams } = new URL(request.url);
  const communitySlug = searchParams.get('community');

  const rows = await prisma.leaderboardScore.findMany({
    where: {
      ...(communitySlug ? { community: { slug: communitySlug } } : {}),
      user: { status: { in: [MemberStatus.member, MemberStatus.probationary] } },
    },
    include: { user: { select: { name: true } } },
    orderBy: { totalPoints: 'desc' },
    take: 20,
  });

  const result: LeaderboardRow[] = rows.map((row, idx) => ({
    user_id: row.userId,
    name: row.user?.name ?? null,
    total_points: row.totalPoints,
    rank: row.rank ?? idx + 1,
  }));

  return result;
});
