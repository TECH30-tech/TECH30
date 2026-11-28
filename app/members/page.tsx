import { MemberStatus } from "@prisma/client";
import Image from "next/image";
import { prisma } from "@/lib/prisma";
import { BRAND_HANDLE_PREFIX } from "@/lib/constants";
import Link from "next/link";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Directory // TECH30",
  description: "TECH30 members and probationary nodes.",
};

interface ProfileRow {
  name: string | null;
  headline: string | null;
  role: string | null;
  memberId: string | null;
  avatarUrl: string | null;
  createdAt: Date;
}

export default async function MembersPage() {
  const [members, probationary] = await Promise.all([
    prisma.profile.findMany({
      where: { status: MemberStatus.member },
      select: {
        name: true,
        headline: true,
        role: true,
        memberId: true,
        avatarUrl: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.profile.findMany({
      where: { status: MemberStatus.probationary },
      select: {
        name: true,
        headline: true,
        role: true,
        memberId: true,
        avatarUrl: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#0a0a0a",
        color: "#e9e7e0",
        fontFamily: "var(--font-space-mono), ui-monospace, monospace",
        padding: "120px 40px 80px",
      }}
    >
      <div style={{ maxWidth: 800, margin: "0 auto" }}>
        <h1
          style={{
            fontFamily: "var(--font-anton), Anton, sans-serif",
            fontSize: 64,
            textTransform: "uppercase",
            marginBottom: 8,
          }}
        >
          DIRECTORY
        </h1>
        <p style={{ opacity: 0.5, marginBottom: 48 }}>
          ACTIVE NODES ON THE NETWORK
        </p>

        <Section title="Members" rows={members} />
        <Section title="Probationary" rows={probationary} />
      </div>
    </main>
  );
}

function Section({ title, rows }: { title: string; rows: ProfileRow[] }) {
  if (rows.length === 0) return null;

  return (
    <section style={{ marginBottom: 56 }}>
      <h2
        style={{
          fontSize: 12,
          letterSpacing: "0.2em",
          opacity: 0.4,
          marginBottom: 18,
          borderBottom: "1px solid rgba(233,231,224,0.1)",
          paddingBottom: 10,
        }}
      >
        {title}{" "}
        <span style={{ opacity: 0.6 }}>({rows.length})</span>
      </h2>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {rows.map((p) =>
          p.memberId ? (
            <Link
              key={p.memberId}
              href={`/v/${p.memberId}`}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 16,
                padding: 16,
                border: "1px solid rgba(233,231,224,0.12)",
                textDecoration: "none",
                color: "inherit",
              }}
            >
              {p.avatarUrl ? (
                <Image
                  src={p.avatarUrl}
                  alt=""
                  width={48}
                  height={48}
                  unoptimized
                  style={{
                    borderRadius: "50%",
                    border: "1px solid rgba(233,231,224,0.2)",
                  }}
                />
              ) : (
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: "50%",
                    background: "rgba(233,231,224,0.08)",
                    border: "1px solid rgba(233,231,224,0.2)",
                  }}
                />
              )}
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, letterSpacing: "0.04em" }}>
                  {p.name || "Member"}
                </div>
                <div style={{ fontSize: 11, opacity: 0.5, marginTop: 4 }}>
                  {p.headline || p.role || "—"}
                </div>
              </div>
              <div style={{ fontSize: 10, opacity: 0.35 }}>
                {`${BRAND_HANDLE_PREFIX}${p.memberId}`}
              </div>
            </Link>
          ) : null
        )}
      </div>
    </section>
  );
}
