import { ImageResponse } from "next/og";
import { MemberStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { BRAND_HANDLE_PREFIX } from "@/lib/constants";

export const alt = "TECH30 profile";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const MEMBER_ID_RE = /^(T30|SLZ)-(\d{6}-[A-Z0-9]{5}|[A-Z0-9]{4}-\d{4})$/i;

interface Props {
  params: Promise<{ id: string }>;
}

export default async function Image({ params }: Props) {
  const { id } = await params;

  let name = "";
  let handle = "";
  let isProbationary = false;

  if (MEMBER_ID_RE.test(id)) {
    const profile = await prisma.profile.findFirst({
      where: {
        memberId: id,
        status: { in: [MemberStatus.member, MemberStatus.probationary] },
      },
      select: { name: true, memberId: true, status: true },
    });
    if (profile && profile.memberId) {
      name = profile.name || "MEMBER";
      handle = `${BRAND_HANDLE_PREFIX}${profile.memberId}`;
      isProbationary = profile.status === MemberStatus.probationary;
    }
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#0a0a0f",
          color: "#e9e7e0",
          fontFamily:
            'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
          padding: 60,
        }}
      >
        <div style={{ fontSize: 24, letterSpacing: "0.2em", opacity: 0.5 }}>
          TECH30
        </div>

        <div>
          <div
            style={{
              fontSize: 72,
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "-0.02em",
              lineHeight: 1,
              marginBottom: 20,
            }}
          >
            {name}
          </div>
          {handle && (
            <div style={{ fontSize: 28, color: "#7ec8e3" }}>{handle}</div>
          )}
          {isProbationary && (
            <div style={{ marginTop: 16, fontSize: 20, color: "#7ec8e3" }}>
              PROBATIONARY
            </div>
          )}
        </div>

        <div style={{ fontSize: 18, opacity: 0.4 }}>tech30.in</div>
      </div>
    ),
    { ...size }
  );
}
