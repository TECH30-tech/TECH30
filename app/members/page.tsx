import { MemberStatus } from "@prisma/client";
import Image from "next/image";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import {
  buildWhere,
  paginate,
  MEMBERS_PAGE_SIZE,
  getFilterOptions,
  getMembersBasePage,
  type MemberFilters,
  type MemberListRow,
} from "@/lib/members-queries";
import { BRAND_HANDLE_PREFIX } from "@/lib/constants";
import { SigilAvatar } from "@/app/components/SigilAvatar";
import { hashSigil } from "@/app/lib/sigils";
import { hashStr } from "@/app/lib/utils";
import { Navbar } from "@/app/components/Navbar";
import { PageLabels } from "@/app/components/PageLabels";
import { FaintBackdrop } from "@/app/components/FaintBackdrop";
import { getSessionUser } from "@/lib/supabase/server";
import { getIsAdmin } from "@/lib/guards";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Members // TECH30",
  description: "TECH30 members and probationary nodes.",
  openGraph: {
    title: "Members // TECH30",
    description: "TECH30 members and probationary nodes.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Members // TECH30",
    description: "TECH30 members and probationary nodes.",
  },
};

interface Props {
  searchParams?: Promise<MemberFilters & { page?: string }>;
}

export default async function MembersPage({ searchParams }: Props) {
  const params = (await searchParams) ?? {};
  const scalar = (value: unknown, maxLength: number) =>
    typeof value === "string" ? value.slice(0, maxLength) : undefined;
  const filters: MemberFilters = {
    q: scalar(params.q, 100),
    branch: scalar(params.branch, 50),
    year: scalar(params.year, 8),
  };
  const rawPage = scalar(params.page, 16);

  const user = await getSessionUser();
  // Started now, awaited after the member queries so they run in parallel.
  const isAdminPromise = user ? getIsAdmin(user.id) : Promise.resolve(false);
  isAdminPromise.catch(() => {}); // still throws at the await below; just not "unhandled"

  const listSelect = {
    name: true,
    email: true,
    headline: true,
    role: true,
    branch: true,
    year: true,
    memberId: true,
    avatarUrl: true,
    customSigil: true,
    status: true,
  };

  const isBasePage =
    !filters.q && !filters.branch && !filters.year && (!rawPage || rawPage === "1");

  let branches: string[] = [];
  let years: number[] = [];
  let membersCount = 0;
  let probationaryCount = 0;
  let members: MemberListRow[] = [];
  let probationary: MemberListRow[] = [];

  if (isBasePage) {
    const base = await getMembersBasePage();
    branches = base.branches;
    years = base.years;
    membersCount = base.membersCount;
    probationaryCount = base.probationaryCount;
    members = base.members;
    probationary = base.probationary;
  } else {
    let options: { branches: string[]; years: number[] };
    [options, membersCount, probationaryCount] = await Promise.all([
      getFilterOptions(),
      prisma.profile.count({ where: buildWhere(MemberStatus.member, filters) }),
      prisma.profile.count({ where: buildWhere(MemberStatus.probationary, filters) }),
    ]);
    branches = options.branches;
    years = options.years;

    const membersPagination = paginate(membersCount, rawPage, MEMBERS_PAGE_SIZE);
    const probationaryPagination = paginate(
      probationaryCount,
      rawPage,
      MEMBERS_PAGE_SIZE
    );

    [members, probationary] = await Promise.all([
      prisma.profile.findMany({
        where: buildWhere(MemberStatus.member, filters),
        select: listSelect,
        orderBy: { name: "asc" },
        skip: membersPagination.skip,
        take: membersPagination.take,
      }),
      prisma.profile.findMany({
        where: buildWhere(MemberStatus.probationary, filters),
        select: listSelect,
        orderBy: { name: "asc" },
        skip: probationaryPagination.skip,
        take: probationaryPagination.take,
      }),
    ]);
  }

  const membersPagination = paginate(membersCount, rawPage, MEMBERS_PAGE_SIZE);
  const probationaryPagination = paginate(
    probationaryCount,
    rawPage,
    MEMBERS_PAGE_SIZE
  );

  const totalCount = membersCount + probationaryCount;
  const isAdmin = await isAdminPromise;

  function href(overrides: Record<string, string | undefined>) {
    const next = new URLSearchParams();
    if (filters.q) next.set("q", filters.q);
    if (filters.branch) next.set("branch", filters.branch);
    if (filters.year) next.set("year", filters.year);
    if (params.page) next.set("page", params.page);

    for (const [key, value] of Object.entries(overrides)) {
      if (value === undefined || value === "") {
        next.delete(key);
      } else {
        next.set(key, value);
      }
    }

    const qs = next.toString();
    return qs ? `/members?${qs}` : "/members";
  }

  return (
    <>
      <Navbar isAdmin={isAdmin} />
      <FaintBackdrop atmosphere="grain" />
      <PageLabels
        kicker={["MEMBER DIRECTORY", "TECH30"]}
        bottomLine="ACTIVE NODES ON THE NETWORK"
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
        <header style={{ textAlign: "center", marginBottom: 48 }}>
          <h1
            style={{
              fontFamily: "var(--font-anton), Anton, sans-serif",
              fontSize: "clamp(64px, 14vw, 120px)",
              textTransform: "uppercase",
              lineHeight: 0.9,
              marginBottom: 18,
            }}
          >
            Members
          </h1>
          <div
            style={{
              fontSize: 11,
              letterSpacing: "0.34em",
              textTransform: "uppercase",
              opacity: 0.5,
            }}
          >
            ACTIVE NODES ON THE NETWORK // {totalCount}
          </div>
        </header>

        <section style={{ width: "100%", maxWidth: 880 }}>
          <form
            method="get"
            action="/members"
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 12,
              alignItems: "center",
              marginBottom: 20,
              paddingBottom: 20,
              borderBottom: "1px solid rgba(233,231,224,0.1)",
            }}
          >
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                flex: 1,
                minWidth: 220,
              }}
            >
              <span style={{ fontSize: 10, letterSpacing: "0.12em", opacity: 0.5 }}>
                SEARCH
              </span>
              <input
                type="search"
                name="q"
                defaultValue={filters.q ?? ""}
                placeholder="name"
                aria-label="Search members by name"
                style={{
                  flex: 1,
                  background: "rgba(233,231,224,0.05)",
                  border: "1px solid rgba(233,231,224,0.15)",
                  color: "inherit",
                  padding: "8px 12px",
                  fontFamily: "inherit",
                  fontSize: 12,
                  outline: "none",
                }}
              />
            </label>
            {filters.branch && <input type="hidden" name="branch" value={filters.branch} />}
            {filters.year && <input type="hidden" name="year" value={filters.year} />}
            <button
              type="submit"
              className="t30-btn-ghost"
              style={{
                background: "transparent",
                border: "1px solid rgba(233,231,224,0.25)",
                color: "inherit",
                padding: "8px 14px",
                fontFamily: "inherit",
                fontSize: 10,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                cursor: "pointer",
                transition: "border-color 0.2s ease",
              }}
            >
              Search
            </button>
          </form>

          <FilterRow
            label="BRANCH"
            options={branches}
            active={filters.branch}
            param="branch"
            href={href}
          />
          <FilterRow
            label="YEAR"
            options={years.map(String)}
            active={filters.year}
            param="year"
            href={href}
          />

          {totalCount === 0 ? (
            <p style={{ opacity: 0.5, marginTop: 40, fontSize: 13, textAlign: "center" }}>
              No nodes match these filters.
            </p>
          ) : (
            <>
              <Section
                title="Members"
                rows={members}
                count={membersCount}
                pagination={membersPagination}
                href={href}
              />
              <Section
                title="Probationary"
                rows={probationary}
                count={probationaryCount}
                pagination={probationaryPagination}
                href={href}
                badge="Probationary"
              />
            </>
          )}
        </section>
      </main>
    </>
  );
}

function FilterRow({
  label,
  options,
  active,
  param,
  href,
}: {
  label: string;
  options: string[];
  active?: string;
  param: string;
  href: (overrides: Record<string, string | undefined>) => string;
}) {
  if (options.length === 0) return null;

  return (
    <div
      role="group"
      aria-label={`Filter by ${label.toLowerCase()}`}
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 8,
        alignItems: "center",
        marginBottom: 14,
      }}
    >
      <span
        style={{
          fontSize: 10,
          letterSpacing: "0.12em",
          opacity: 0.5,
          marginRight: 4,
          textTransform: "uppercase",
        }}
      >
        {label}
      </span>
      {active && (
        <Link
          href={href({ [param]: undefined, page: undefined })}
          className="t30-filter-chip"
          style={{
            fontSize: 10,
            letterSpacing: "0.08em",
            padding: "5px 10px",
            border: "1px solid rgba(233,231,224,0.25)",
            color: "inherit",
            textDecoration: "none",
            opacity: 0.7,
            transition: "border-color 0.2s ease, opacity 0.2s ease",
          }}
        >
          Clear
        </Link>
      )}
      {/* A new filter starts at page 1. Search drops it too: the form sends no page. */}
      {options.map((option) => {
        const isActive = active?.toLowerCase() === option.toLowerCase();
        return (
          <Link
            key={option}
            href={href({ [param]: isActive ? undefined : option, page: undefined })}
            aria-pressed={isActive}
            className={isActive ? "t30-filter-chip-active" : "t30-filter-chip"}
            style={{
              fontSize: 10,
              letterSpacing: "0.08em",
              padding: "5px 10px",
              border: "1px solid",
              borderColor: isActive
                ? "rgba(126,200,227,0.6)"
                : "rgba(233,231,224,0.15)",
              color: isActive ? "#7ec8e3" : "inherit",
              textDecoration: "none",
              transition: "border-color 0.2s ease, color 0.2s ease",
            }}
          >
            {option}
          </Link>
        );
      })}
    </div>
  );
}

type Row = MemberListRow;

function Section({
  title,
  rows,
  count,
  pagination,
  href,
  badge,
}: {
  title: string;
  rows: Row[];
  count: number;
  pagination: ReturnType<typeof paginate>;
  href: (overrides: Record<string, string | undefined>) => string;
  badge?: string;
}) {
  if (count === 0) return null;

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
          textTransform: "uppercase",
        }}
      >
        {title}{" "}
        <span style={{ opacity: 0.6 }}>({count})</span>
      </h2>

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {rows.map((p) =>
          p.memberId ? (
            <Link
              key={p.memberId}
              href={`/v/${p.memberId}`}
              className="t30-member-row"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 16,
                padding: 16,
                border: "1px solid rgba(233,231,224,0.12)",
                textDecoration: "none",
                color: "inherit",
                transition: "border-color 0.2s ease, background 0.2s ease",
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
                <SigilAvatar
                  cells={
                    p.customSigil.length === 25
                      ? p.customSigil
                      : hashSigil(
                          hashStr(
                            ((p.name || p.email) + "|" + p.email).toLowerCase()
                          )
                        )
                  }
                  title={p.name || "Member"}
                />
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, letterSpacing: "0.04em" }}>
                  {p.name || "Member"}
                  {badge && p.status === MemberStatus.probationary && (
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
                      {badge}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 11, opacity: 0.5, marginTop: 4 }}>
                  {[p.branch, p.year, p.role].filter(Boolean).join(" · ") || "—"}
                </div>
                {p.headline && (
                  <div
                    style={{
                      fontSize: 10,
                      opacity: 0.35,
                      marginTop: 4,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {p.headline}
                  </div>
                )}
              </div>
              <div
                className="t30-member-handle"
                style={{
                  fontSize: 10,
                  opacity: 0.35,
                  whiteSpace: "nowrap",
                }}
              >
                {`${BRAND_HANDLE_PREFIX}${p.memberId}`}
              </div>
            </Link>
          ) : null
        )}
      </div>

      {pagination.totalPages > 1 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginTop: 20,
            fontSize: 11,
            opacity: 0.5,
          }}
        >
          <Link
            href={href({
              page: pagination.hasPrev
                ? String(pagination.currentPage - 1)
                : undefined,
            })}
            aria-disabled={!pagination.hasPrev}
            style={{
              color: "inherit",
              textDecoration: "none",
              opacity: pagination.hasPrev ? 1 : 0.25,
              pointerEvents: pagination.hasPrev ? "auto" : "none",
            }}
          >
            ← Previous
          </Link>
          <span>
            Page {pagination.currentPage} of {pagination.totalPages}
          </span>
          <Link
            href={href({
              page: pagination.hasNext
                ? String(pagination.currentPage + 1)
                : undefined,
            })}
            aria-disabled={!pagination.hasNext}
            style={{
              color: "inherit",
              textDecoration: "none",
              opacity: pagination.hasNext ? 1 : 0.25,
              pointerEvents: pagination.hasNext ? "auto" : "none",
            }}
          >
            Next →
          </Link>
        </div>
      )}
    </section>
  );
}
