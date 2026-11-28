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

export default async function AdminPage() {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  if (!(await getIsAdmin(user.id))) {
    notFound();
  }

  const [profiles, isOwner] = await Promise.all([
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
  ]);

  const rows: AdminProfile[] = profiles.map((p) => ({
    ...p,
    createdAt: p.createdAt.toISOString(),
  }));

  return <AdminClient profiles={rows} currentUserId={user.id} isOwner={isOwner} />;
}
