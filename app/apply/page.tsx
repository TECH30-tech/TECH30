import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FaintBackdrop } from "@/app/components/FaintBackdrop";
import { Navbar } from "@/app/components/Navbar";
import { readApplyState } from "@/lib/apply/state";
import { prisma } from "@/lib/prisma";
import { isActiveAdmin } from "@/lib/guards";
import { getSessionUser } from "@/lib/supabase/server";
import { ApplyForm } from "./ApplyForm";
import { identityLine } from "./view";
import "./apply.css";

export const metadata: Metadata = {
  title: "Submit // TECH30",
  description: "Submit one project to TECH30.",
};

const SIGN_IN = "/login?redirectTo=/apply";

// Results of the GitHub link round trip (?github=…).
const GITHUB_NOTICES: Record<string, string> = {
  linked: "GitHub linked.",
  denied: "You cancelled the GitHub link.",
  state: "The GitHub link expired. Try again.",
  failed: "GitHub could not be linked. Try again.",
  unavailable: "GitHub linking is not configured yet.",
  rate_limited: "Too many attempts. Try again shortly.",
};

export default async function ApplyPage({ searchParams }: { searchParams: Promise<{ github?: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect(SIGN_IN);

  // OWNER: profiles has no RLS policy for accounts.
  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: {
      name: true,
      email: true,
      branch: true,
      year: true,
      memberId: true,
      githubLogin: true,
      githubId: true,
      isAdmin: true,
      isOwner: true,
      status: true,
    },
  });
  // Signing in again creates a missing profile.
  if (!profile) redirect(SIGN_IN);

  const state = await readApplyState(user.id);
  const { github } = await searchParams;

  return (
    <>
      <Navbar isAdmin={isActiveAdmin(profile)} />
      <FaintBackdrop atmosphere="grain" />
      <main className="apply-page">
        <ApplyForm
          state={state}
          identity={{ name: profile.name?.trim() || profile.email, line: identityLine(profile) }}
          // A link without the account id cannot submit: ask for it again.
          githubLogin={profile.githubId ? profile.githubLogin : null}
          notice={github && Object.hasOwn(GITHUB_NOTICES, github) ? GITHUB_NOTICES[github] : null}
        />
      </main>
    </>
  );
}
