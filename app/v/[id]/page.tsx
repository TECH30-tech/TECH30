import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { cache } from "react";
import { MemberStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { BRAND_DOMAIN, BRAND_HANDLE_PREFIX } from "@/lib/constants";
import { FaintBackdrop } from "@/app/components/FaintBackdrop";
import CopyLink from "./CopyLink";
import { ResumeLink } from "@/app/components/ResumeLink";
import { safeResumeUrl } from "@/lib/resume-link";
import { ProfileShell } from "./ProfileShell";

const MEMBER_ID_RE = /^(T30|SLZ)-(\d{6}-[A-Z0-9]{5}|[A-Z0-9]{4}-\d{4})$/i;

interface Props {
  params: Promise<{ id: string }>;
}

// generateMetadata and the page both need this row; cache() makes it one query.
const getPublicProfile = cache((id: string) =>
  prisma.profile.findFirst({
    where: {
      memberId: id,
      status: { in: [MemberStatus.member, MemberStatus.probationary] },
    },
    select: {
      name: true,
      headline: true,
      bio: true,
      branch: true,
      year: true,
      role: true,
      links: true,
      resumeUrl: true,
      avatarUrl: true,
      memberId: true,
      status: true,
      createdAt: true,
    },
  })
);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  if (!MEMBER_ID_RE.test(id)) {
    return { title: "Not found // TECH30" };
  }

  const profile = await getPublicProfile(id);

  const title = profile?.name ? `${profile.name} // TECH30` : "TECH30 Member";
  const description =
    profile?.headline || profile?.bio || "TECH30 member profile.";

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "profile",
      images: [`/v/${id}/opengraph-image`],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [`/v/${id}/opengraph-image`],
    },
  };
}

export default async function PublicProfilePage({ params }: Props) {
  const { id } = await params;
  if (!MEMBER_ID_RE.test(id)) notFound();

  const profile = await getPublicProfile(id);
  if (!profile || !profile.memberId) notFound();

  const handle = `${BRAND_HANDLE_PREFIX}${profile.memberId}`;
  const isProbationary = profile.status === MemberStatus.probationary;

  return (
    <main
      style={{
        position: "relative",
        zIndex: 10,
        minHeight: "100vh",
        background: "transparent",
        color: "#e9e7e0",
        fontFamily: "var(--font-space-mono), ui-monospace, monospace",
      }}
    >
      <FaintBackdrop />
      <ProfileShell>
        <div className="t30-wrap">
          <div
            className="t30-card t30-reveal"
            style={{ "--d": "0.05s" } as React.CSSProperties}
          >
            <div className="t30-c-top">
            <div className="t30-c-brand">TECH30</div>
            <div className="t30-c-status">
              {isProbationary ? (
                <span style={{ color: "#7ec8e3" }}>PROBATIONARY NODE</span>
              ) : (
                <>
                  <span className="t30-d" /> PUBLIC NODE
                </>
              )}
            </div>
          </div>

          <div className="t30-c-div" />

          {profile.avatarUrl && (
            <Image
              src={profile.avatarUrl}
              alt=""
              width={80}
              height={80}
              unoptimized
              style={{
                borderRadius: "50%",
                marginBottom: 18,
                border: "1px solid rgba(233,231,224,0.2)",
              }}
            />
          )}

          <div className="t30-c-name" style={{ fontSize: "42px" }}>
            {profile.name?.toUpperCase() || "MEMBER"}
          </div>

          {profile.headline && (
            <div
              style={{
                marginTop: 10,
                fontSize: 13,
                letterSpacing: "0.06em",
                color: "#7ec8e3",
              }}
            >
              {profile.headline}
            </div>
          )}

          <div className="t30-c-handle" style={{ marginTop: 12 }}>
            {handle}
          </div>

          <div className="t30-c-div" />

          <div className="t30-c-fields">
            {profile.branch && (
              <div className="t30-c-field">
                <span className="t30-k">BRANCH</span>
                <span className="t30-v">{profile.branch}</span>
              </div>
            )}
            {profile.year && (
              <div className="t30-c-field">
                <span className="t30-k">YEAR</span>
                <span className="t30-v">{profile.year}</span>
              </div>
            )}
            {profile.role && (
              <div className="t30-c-field">
                <span className="t30-k">ROLE</span>
                <span className="t30-v">{profile.role}</span>
              </div>
            )}
          </div>

          {profile.bio && (
            <>
              <div className="t30-c-div" />
              <p
                style={{
                  fontSize: 12,
                  lineHeight: 1.7,
                  color: "rgba(233,231,224,0.65)",
                  whiteSpace: "pre-line",
                  overflowWrap: "anywhere",
                }}
              >
                {profile.bio}
              </p>
            </>
          )}

          {safeResumeUrl(profile.resumeUrl) && (
            <>
              <div className="t30-c-div" />
              <ResumeLink url={profile.resumeUrl} />
            </>
          )}

          {profile.links.length > 0 && (
            <>
              <div className="t30-c-div" />
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {profile.links.map((link) => (
                  <a
                    key={link}
                    href={link}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      fontSize: 12,
                      color: "#7ec8e3",
                      wordBreak: "break-all",
                    }}
                  >
                    {link.replace(/^https?:\/\//, "")}
                  </a>
                ))}
              </div>
            </>
          )}

          <div className="t30-c-div" />

          <CopyLink />

          <div className="t30-c-foot">
            <span>{BRAND_DOMAIN.toUpperCase()}</span>
            <span>
              MEMBER SINCE{" "}
              {profile.createdAt.toISOString().slice(0, 10).replace(/-/g, ".")}
            </span>
          </div>
        </div>
      </div>
    </ProfileShell>
    </main>
  );
}
