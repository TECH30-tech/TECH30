import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MemberStatus } from "@prisma/client";
import { FaintBackdrop } from "@/app/components/FaintBackdrop";
import { Navbar } from "@/app/components/Navbar";
import { canSeeSubmissions, isActiveAdmin } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/supabase/server";
import { submissionId } from "@/lib/apply/submissions";
import { CopyEmailButton } from "./CopyEmailButton";
import { submissionUserSelect } from "@/lib/submission-user-select";
import "./submissions.css";

export const metadata: Metadata = {
  title: "Submissions // TECH30",
  description: "Projects submitted to TECH30. Members only.",
};

// ponytail: one page of the newest 200 per cycle; paginate if a cycle outgrows it.
const LIMIT = 200;

const DATE = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

// Live links are stored https-only; checked again so no other scheme reaches an href.
const safeHttps = (url: string | null) => (url && /^https:\/\//i.test(url) ? url : null);

export default async function SubmissionsPage({ searchParams }: { searchParams: Promise<{ cycle?: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/login?redirectTo=/submissions");

  // Role from the DB, never the token. Cycles load alongside: they reveal nothing.
  const [me, config, cycleRows] = await Promise.all([
    prisma.profile.findUnique({ where: { id: user.id }, select: { status: true, isAdmin: true, isOwner: true } }),
    prisma.applyConfig.findFirst({ select: { cycle: true, deadline: true } }),
    prisma.submission.groupBy({ by: ["cycle"], where: { status: "submitted" }, orderBy: { cycle: "desc" } }),
  ]);
  const isAdmin = isActiveAdmin(me);

  if (!canSeeSubmissions(me)) {
    return (
      <>
        <Navbar isAdmin={isAdmin} />
        <FaintBackdrop atmosphere="grain" />
        <main className="subs-page subs-locked">
          <p className="subs-kicker">ACCESS LOCKED</p>
          <h1 className="subs-title">Members only</h1>
          <p className="subs-muted">Submissions open up once you are a full member.</p>
          <Link className="subs-button" href="/apply">
            Go to Apply
          </Link>
        </main>
      </>
    );
  }

  const cycles = Array.from(new Set([...(config ? [config.cycle] : []), ...cycleRows.map((r) => r.cycle)])).sort(
    (a, b) => b - a,
  );
  const asked = Number((await searchParams).cycle);
  const cycle = cycles.includes(asked) ? asked : (config?.cycle ?? cycles[0] ?? null);

  // Owner role (no RLS): select only what members may see. github_id,
  // github_login and repo_snapshot stay server-only; drafts and pending users never show.
  const rows =
    cycle === null
      ? []
      : await prisma.submission.findMany({
          where: { cycle, status: "submitted", user: { status: { not: MemberStatus.pending } } },
          select: {
            id: true,
            repoOwner: true,
            repoName: true,
            liveProjectUrl: true,
            parts: true,
            hardestProblem: true,
            submittedAt: true,
            user: { select: submissionUserSelect(isAdmin) },
          },
          orderBy: { submittedAt: "desc" },
          take: LIMIT,
        });

  const open = config && cycle === config.cycle && config.deadline > new Date();

  return (
    <>
      <Navbar isAdmin={isAdmin} />
      <FaintBackdrop atmosphere="grain" />
      <main className="subs-page">
        <header className="subs-header">
          <p className="subs-kicker">MEMBERS ONLY // TECH30</p>
          <h1 className="subs-title">Submissions</h1>
          <p className="subs-muted">
            {cycle === null
              ? "No cycle yet."
              : `CYCLE ${cycle} // ${rows.length} SUBMITTED${
                  config && cycle === config.cycle
                    ? ` // ${open ? "CLOSES" : "CLOSED"} ${DATE.format(config.deadline).toUpperCase()}`
                    : ""
                }`}
          </p>
        </header>

        {cycles.length > 1 && (
          <nav className="subs-cycles" aria-label="Cycle">
            {cycles.map((c) => (
              <Link
                key={c}
                href={`/submissions?cycle=${c}`}
                className="subs-chip"
                aria-current={c === cycle ? "page" : undefined}
              >
                Cycle {c}
              </Link>
            ))}
          </nav>
        )}

        {rows.length === 0 ? (
          <p className="subs-empty">Nothing submitted for this cycle yet.</p>
        ) : (
          <ol className="subs-list">
            {rows.map((s) => {
              const repo = s.repoOwner && s.repoName ? `${s.repoOwner}/${s.repoName}` : null;
              const live = safeHttps(s.liveProjectUrl);
              const who = s.user.name?.trim() || "Member";
              const meta = [s.user.branch, s.user.year ? `YEAR ${s.user.year}` : null].filter(Boolean).join(" · ");
              return (
                <li key={s.id} className="subs-card">
                  <div className="subs-card-top">
                    <span className="subs-id">{submissionId(s.id)}</span>
                    {s.submittedAt && (
                      <time dateTime={s.submittedAt.toISOString()}>{DATE.format(s.submittedAt).toUpperCase()}</time>
                    )}
                  </div>
                  <h2 className="subs-name">
                    {s.user.memberId ? <Link href={`/v/${s.user.memberId}`}>{who}</Link> : who}
                  </h2>
                  {meta && <p className="subs-meta">{meta}</p>}
                  <div className="subs-links">
                    {repo && (
                      <a href={`https://github.com/${repo}`} target="_blank" rel="noopener noreferrer ugc">
                        {repo} ↗
                      </a>
                    )}
                    {live && (
                      <a href={live} target="_blank" rel="noopener noreferrer ugc">
                        Live project ↗
                      </a>
                    )}
                    {isAdmin && s.user.email && (
                      <div className="subs-email">
                        <a className="subs-email-link" href={`mailto:${s.user.email}`}>
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                            <rect x="3" y="5" width="18" height="14" />
                            <path d="M3 7l9 6 9-6" />
                          </svg>
                          <span>{s.user.email}</span>
                        </a>
                        <CopyEmailButton email={s.user.email} />
                      </div>
                    )}
                  </div>
                  {(s.parts || s.hardestProblem) && (
                    <details className="subs-writeup">
                      <summary>Read write-up</summary>
                      {s.parts && (
                        <>
                          <h3>Their parts</h3>
                          <p>{s.parts}</p>
                        </>
                      )}
                      {s.hardestProblem && (
                        <>
                          <h3>Hardest problem solved</h3>
                          <p>{s.hardestProblem}</p>
                        </>
                      )}
                    </details>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </main>
    </>
  );
}
