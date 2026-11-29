import type { Metadata } from "next";
import { redirect, notFound } from "next/navigation";
import { getSessionUser } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { toProfileJson } from "@/lib/profile";
import { MemberStatus } from "@prisma/client";
import ProfileClient from "./ProfileClient";
import { WaitingScreen } from "./WaitingScreen";

export const metadata: Metadata = {
  title: "—— // MEMBER CREDENTIAL",
};

export default async function ProfilePage() {
  const user = await getSessionUser();

  if (!user) {
    redirect("/login");
  }

  // One query, rendered on the server: the client no longer fetches
  // /api/profile after hydration.
  const profile = await prisma.profile.findUnique({ where: { id: user.id } });

  if (!profile) {
    notFound();
  }

  if (profile.status === MemberStatus.pending) {
    return <WaitingScreen />;
  }

  return <ProfileClient isAdmin={profile.isAdmin} initialProfile={toProfileJson(profile)} />;
}
