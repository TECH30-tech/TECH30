import { redirect } from 'next/navigation';
import { ActiveApplications } from '@/components/dashboard/ActiveApplications';
import { ActivityStats } from '@/components/dashboard/ActivityStats';
import { CommunityCard } from '@/components/dashboard/CommunityCard';
import { Leaderboard } from '@/components/dashboard/Leaderboard';
import { RoadmapProgress } from '@/components/dashboard/RoadmapProgress';
import { TicketsPanel } from '@/components/dashboard/TicketsPanel';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { prisma } from '@/lib/prisma';
import type { CommunityWithMembership } from '@/types/community';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const [communitiesAll, memberships, activity, applications, roadmapTotal, roadmapDone] =
    await Promise.all([
      prisma.community.findMany({
        where: { isActive: true },
        orderBy: { name: 'asc' },
      }),
      prisma.communityMember.findMany({
        where: { userId: user.id },
        select: { communityId: true },
      }),
      prisma.activityLog.aggregate({
        where: { userId: user.id },
        _sum: { points: true },
        _count: true,
      }),
      prisma.application.findMany({
        where: { userId: user.id, status: { in: ['pending', 'approved'] } },
        include: { community: { select: { name: true } } },
        orderBy: { appliedAt: 'desc' },
      }),
      prisma.roadmapItem.count(),
      prisma.userRoadmapProgress.count({
        where: { userId: user.id, completed: true },
      }),
    ]);

  const joined = new Set(memberships.map((m) => m.communityId));
  const communities: CommunityWithMembership[] = communitiesAll.map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug as CommunityWithMembership['slug'],
    description: c.description,
    icon_url: c.iconUrl,
    product_url: c.productUrl,
    is_active: c.isActive,
    is_member: joined.has(c.id),
  }));

  const totalPoints = activity._sum.points ?? 0;
  const actions = activity._count;

  const applicationItems = applications.map((a) => ({
    id: a.id,
    community_name: a.community?.name ?? 'Unknown',
    status: a.status,
    applied_at: a.appliedAt.toISOString(),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-sm text-slate-500">Your Socializ activity at a glance.</p>
      </div>

      <ActivityStats totalPoints={totalPoints} actions={actions} communitiesJoined={joined.size} />

      <section>
        <h2 className="mb-3 text-lg font-semibold">Communities</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {communities.map((c) => (
            <CommunityCard key={c.id} community={c} />
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <RoadmapProgress total={roadmapTotal} completed={roadmapDone} />
        <ActiveApplications applications={applicationItems} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Leaderboard />
        <TicketsPanel />
      </div>
    </div>
  );
}
