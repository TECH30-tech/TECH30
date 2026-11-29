import { MemberStatus, Prisma } from "@prisma/client";
import Image from "next/image";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { rankWithTies } from "@/lib/points";
import {
  getLeaderboardRows,
  getUserPoints,
  countHigherScores,
  type LeaderboardPeriod,
} from "@/lib/points-queries";
import { SigilAvatar } from "@/app/components/SigilAvatar";
import { hashSigil } from "@/app/lib/sigils";
import { hashStr } from "@/app/lib/utils";
import { Navbar } from "@/app/components/Navbar";
import { CornerBrackets } from "@/app/components/CornerBrackets";
import { PageLabels } from "@/app/components/PageLabels";
import { FaintBackdrop } from "@/app/components/FaintBackdrop";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getIsAdmin } from "@/lib/guards";

export const dynamic = "force-dynamic";
export const revalidate = 60;

export const metadata = {
  title: "Leaderboard // TECH30",
  description: "Global TECH30 points leaderboard.",
  robots: {
    index: false,
    follow: true,
  },
  openGraph: {
    title: "Leaderboard // TECH30",
    description: "Global TECH30 points leaderboard.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Leaderboard // TECH30",
    description: "Global TECH30 points leaderboard.",
  },
};

const TAKE = 50;
const PERIODS = [
  { key: "all", label: "All time" },
  { key: "month", label: "This month" },
] as const;

type Period = (typeof PERIODS)[number]["key"];

interface Props {
  searchParams?: Promise<{ period?: string }>;
}

interface LeaderboardEntry {
  userId: string;
  memberId: string | null;
  name: string | null;
  avatarUrl: string | null;
  customSigil: boolean[];
  branch: string | null;
  year: number | null;
  status: MemberStatus;
  points: number;
}

export default async function LeaderboardPage({ searchParams }: Props) {
  const params = (await searchParams) ?? {};
  const period: Period = params.period === "month" ? "month" : "all";

  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  const isAdmin = user ? await getIsAdmin(user.id) : false;

  const entries = await loadEntries(period);
  const topFifty = rankWithTies(entries);

  let yourRow: (LeaderboardEntry & { rank: number }) | null = null;

  if (user) {
    const isInTop = topFifty.some((r) => r.userId === user.id);
    if (!isInTop) {
      const yourEntry = await loadUserEntry(user.id, period);
      if (yourEntry && yourEntry.points !== 0) {
        const higher = await countHigher(yourEntry.points, period);
        yourRow = { ...yourEntry, rank: higher + 1 };
      }
    }
  }

  return (
    <>
      <Navbar isAdmin={isAdmin} />
      <FaintBackdrop atmosphere="grain" />
      <CornerBrackets />
      <PageLabels
        kicker={["GLOBAL LEADERBOARD", "TECH30"]}
        bottomLine="POINTS AWARDED BY ADMINS FOR CONTRIBUTIONS"
      />

      <main
        style={{
          position: "relative",
          zIndex: 10,
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          color: "#e9e7e0",
          fontFamily: "var(--font-space-mono), ui-monospace, monospace",
          padding: "140px 24px 96px",
        }}
      >
        <header style={{ textAlign: "center", marginBottom: 36 }}>
          <h1
            style={{
              fontFamily: "var(--font-anton), Anton, sans-serif",
              fontSize: "clamp(64px, 14vw, 120px)",
              textTransform: "uppercase",
              lineHeight: 0.9,
              marginBottom: 18,
            }}
          >
            Leaderboard
          </h1>
          <div
            style={{
              fontSize: 11,
              letterSpacing: "0.34em",
              textTransform: "uppercase",
              opacity: 0.5,
            }}
          >
            GLOBAL RANKINGS // {period === "month" ? "THIS MONTH" : "ALL TIME"}
          </div>
        </header>

        <nav
          aria-label="Leaderboard period"
          style={{
            display: "flex",
            gap: 12,
            marginBottom: 36,
            borderBottom: "1px solid rgba(233,231,224,0.1)",
          }}
        >
          {PERIODS.map((p) => {
            const active = p.key === period;
            return (
              <Link
                key={p.key}
                href={`/leaderboard${p.key === "all" ? "" : `?period=${p.key}`}`}
                aria-current={active ? "page" : undefined}
                style={{
                  padding: "10px 16px",
                  fontSize: 11,
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                  textDecoration: "none",
                  color: active ? "#e9e7e0" : "rgba(233,231,224,0.45)",
                  borderBottom: active ? "2px solid #e9e7e0" : "2px solid transparent",
                  marginBottom: -1,
                }}
              >
                {p.label}
              </Link>
            );
          })}
        </nav>

        <section style={{ width: "100%", maxWidth: 720 }}>
          {topFifty.length === 0 ? (
            <p style={{ opacity: 0.5, marginTop: 40, fontSize: 13, textAlign: "center" }}>
              No points awarded yet.
            </p>
          ) : (
            <>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                {topFifty.map((row, index) => renderRow(row, index < 3))}
              </div>

              {yourRow && (
                <div style={{ marginTop: 32 }}>
                  <div
                    style={{
                      fontSize: 10,
                      letterSpacing: "0.2em",
                      opacity: 0.4,
                      marginBottom: 12,
                      textTransform: "uppercase",
                    }}
                  >
                    Your rank
                  </div>
                  {renderRow(yourRow, false, true)}
                </div>
              )}
            </>
          )}
        </section>
      </main>
    </>
  );
}

async function loadEntries(period: Period): Promise<LeaderboardEntry[]> {
  const pointsRows = await getLeaderboardRows(period as LeaderboardPeriod, TAKE);
  if (pointsRows.length === 0) return [];

  const profiles = await prisma.profile.findMany({
    where: {
      id: { in: pointsRows.map((r) => r.userId) },
      status: { in: [MemberStatus.member, MemberStatus.probationary] },
    },
    select: profileSelect,
  });

  const byId = new Map(profiles.map((p) => [p.id, p]));

  return pointsRows
    .map((r) => toEntry(byId.get(r.userId)!, r.points))
    .filter((e): e is LeaderboardEntry => e !== null);
}

async function loadUserEntry(
  userId: string,
  period: Period
): Promise<LeaderboardEntry | null> {
  const profile = await prisma.profile.findUnique({
    where: { id: userId },
    select: profileSelect,
  });

  if (!profile || profile.status === MemberStatus.pending) return null;

  const points = await getUserPoints(userId, period as LeaderboardPeriod);
  return points === 0 ? null : toEntry(profile, points);
}

async function countHigher(points: number, period: Period): Promise<number> {
  return countHigherScores(points, period as LeaderboardPeriod);
}

const profileSelect = {
  id: true,
  memberId: true,
  name: true,
  avatarUrl: true,
  customSigil: true,
  branch: true,
  year: true,
  status: true,
} as const;

type ProfileSelect = Prisma.ProfileGetPayload<{ select: typeof profileSelect }>;

function toEntry(profile: ProfileSelect | undefined, points: number): LeaderboardEntry | null {
  if (!profile) return null;
  return {
    userId: profile.id,
    memberId: profile.memberId,
    name: profile.name,
    avatarUrl: profile.avatarUrl,
    customSigil: profile.customSigil,
    branch: profile.branch,
    year: profile.year,
    status: profile.status,
    points,
  };
}

function renderRow(
  row: LeaderboardEntry & { rank: number },
  highlight: boolean,
  yourRow = false
) {
  if (!row.memberId) return null;

  const topStyle = highlight
    ? {
        background: "rgba(233,231,224,0.06)",
        borderColor: "rgba(233,231,224,0.35)",
      }
    : {};

  return (
    <Link
      key={row.userId}
      href={`/v/${row.memberId!}`}
      className="t30-leaderboard-row"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 16,
        padding: "14px 16px",
        border: "1px solid rgba(233,231,224,0.12)",
        textDecoration: "none",
        color: "inherit",
        transition: "border-color 0.2s ease, background 0.2s ease",
        ...topStyle,
      }}
    >
      <div
        style={{
          width: 44,
          textAlign: "right",
          fontFamily: "var(--font-anton), Anton, sans-serif",
          fontSize: 22,
          opacity: yourRow ? 0.7 : 0.9,
        }}
      >
        #{row.rank}
      </div>

      {row.avatarUrl ? (
        <Image
          src={row.avatarUrl}
          alt=""
          width={40}
          height={40}
          unoptimized
          style={{
            borderRadius: "50%",
            border: "1px solid rgba(233,231,224,0.2)",
          }}
        />
      ) : (
        <SigilAvatar
          cells={
            row.customSigil.length === 25
              ? row.customSigil
              : hashSigil(hashStr(((row.name || "") + "|" + row.userId).toLowerCase()))
          }
          title={row.name || "Member"}
        />
      )}

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 700, letterSpacing: "0.04em" }}>
          {row.name || "Member"}
          {row.status === MemberStatus.probationary && (
            <span
              style={{
                marginLeft: 10,
                fontSize: 9,
                letterSpacing: "0.1em",
                color: "#7ec8e3",
                border: "1px solid rgba(126,200,227,0.4)",
                padding: "2px 6px",
                verticalAlign: "middle",
                textTransform: "uppercase",
              }}
            >
              Probationary
            </span>
          )}
        </div>
        <div style={{ fontSize: 11, opacity: 0.5, marginTop: 4 }}>
          {[row.branch, row.year].filter(Boolean).join(" · ") || "—"}
        </div>
      </div>

      <div
        style={{
          fontFamily: "var(--font-anton), Anton, sans-serif",
          fontSize: 22,
          whiteSpace: "nowrap",
        }}
      >
        {row.points}
      </div>
    </Link>
  );
}
