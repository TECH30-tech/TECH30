import { notFound, redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getIsAdmin, getIsOwner } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { MemberStatus } from "@prisma/client";
import { AdminClient } from "./AdminClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Admin // TECH30",
  description: "Member approval gate.",
};

export interface AdminProfile {
  id: string;
  name: string | null;
  email: string;
  memberId: string | null;
  status: MemberStatus;
  isAdmin: boolean;
  isOwner: boolean;
  createdAt: string;
}

export interface RecentAward {
  id: string;
  points: number;
  reason: string;
  createdAt: string;
  targetName: string | null;
  awardedByName: string | null;
}

export default async function AdminPage() {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  if (!(await getIsAdmin(user.id))) {
    notFound();
  }

  const [profiles, isOwner, recentLogs] = await Promise.all([
    prisma.profile.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        memberId: true,
        status: true,
        isAdmin: true,
        isOwner: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    }),
    getIsOwner(user.id),
    prisma.activityLog.findMany({
      where: { action: "points_awarded" },
      orderBy: { createdAt: "desc" },
      take: 20,
      include: { user: { select: { name: true } } },
    }),
  ]);

  const rows: AdminProfile[] = profiles.map((p) => ({
    ...p,
    createdAt: p.createdAt.toISOString(),
  }));

  const awarderIds = recentLogs
    .map((log) => {
      const meta = log.metadata as Record<string, unknown> | null;
      return typeof meta?.awardedBy === "string" ? meta.awardedBy : null;
    })
    .filter((id): id is string => Boolean(id));

  const awarders = await prisma.profile.findMany({
    where: { id: { in: Array.from(new Set(awarderIds)) } },
    select: { id: true, name: true },
  });

  const awarderById = new Map(awarders.map((a) => [a.id, a.name]));

  const recentAwards: RecentAward[] = recentLogs.map((log) => {
    const meta = log.metadata as Record<string, unknown> | null;
    const awardedById = typeof meta?.awardedBy === "string" ? meta.awardedBy : null;
    const reason = typeof meta?.reason === "string" ? meta.reason : "";

    return {
      id: log.id,
      points: log.points,
      reason,
      createdAt: log.createdAt.toISOString(),
      targetName: log.user?.name ?? null,
      awardedByName: awardedById ? (awarderById.get(awardedById) ?? null) : null,
    };
  });

  return (
    <AdminClient
      profiles={rows}
      currentUserId={user.id}
      isOwner={isOwner}
      recentAwards={recentAwards}
    />
  );
}
