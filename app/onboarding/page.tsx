import { redirect } from "next/navigation";
import { createServerSupabaseClient, getSessionUser } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import OnboardingClient from "./OnboardingClient";

export default async function OnboardingPage() {
  const user = await getSessionUser();

  if (!user) {
    redirect("/login");
  }

  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
  });

  if (profile && profile.name && profile.branch && profile.year && profile.role) {
    redirect("/profile");
  }

  // Google name prefill; absent under the dev login.
  const supabase = await createServerSupabaseClient();
  const { data: { user: authUser } } = await supabase.auth.getUser();
  const metadata = (authUser?.user_metadata ?? {}) as Record<string, unknown>;
  const googleName =
    (typeof metadata.full_name === "string" && metadata.full_name) ||
    (typeof metadata.name === "string" && metadata.name) ||
    "";

  return (
    <OnboardingClient
      googleName={googleName}
      profile={{
        name: profile?.name ?? "",
        branch: profile?.branch ?? "",
        year: profile?.year ?? null,
        role: profile?.role ?? "",
      }}
    />
  );
}
