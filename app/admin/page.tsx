import { notFound } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getIsAdmin } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { MemberStatus } from "@prisma/client";
import { AdminClient } from "./AdminClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Admin // TECH30",
  description: "Member approval gate.",
};

interface AdminProfile {
  id: string;
  name: string | null;
  email: string;
  memberId: string | null;
  status: MemberStatus;
  createdAt: string;
}

export default async function AdminPage() {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user || !(await getIsAdmin(user.id))) {
    notFound();
  }

  const profiles = await prisma.profile.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      memberId: true,
      status: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });

  const rows: AdminProfile[] = profiles.map((p) => ({
    ...p,
    createdAt: p.createdAt.toISOString(),
  }));

  return <AdminClient profiles={rows} />;
}
