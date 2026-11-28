import type { Metadata } from "next";
import { redirect, notFound } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { MemberStatus } from "@prisma/client";
import ProfileClient from "./ProfileClient";
import { WaitingScreen } from "./WaitingScreen";

export const metadata: Metadata = {
  title: "—— // MEMBER CREDENTIAL",
};

export default async function ProfilePage() {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: { id: true, status: true, isAdmin: true },
  });

  if (!profile) {
    notFound();
  }

  if (profile.status === MemberStatus.pending) {
    return <WaitingScreen />;
  }

  return <ProfileClient isAdmin={profile.isAdmin} />;
}
