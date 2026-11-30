import { safeResumeUrl } from "@/lib/resume-link";

// The resume bar. Renders nothing unless the link passes the safety check.
export function ResumeLink({ url }: { url: string | null | undefined }) {
  const safe = safeResumeUrl(url);
  if (!safe) return null;

  return (
    <div className="t30-resume">
      <svg aria-hidden="true" width="18" height="22" viewBox="0 0 18 22" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M1 1h10l6 6v14H1z" />
        <path d="M11 1v6h6M5 12h8M5 16h8" />
      </svg>
      <div className="t30-resume-text">
        <span className="t30-resume-title">Resume</span>
        <span className="t30-resume-host">{safe.hostname}</span>
      </div>
      <a
        className="t30-resume-open"
        href={safe.href}
        target="_blank"
        rel="noopener noreferrer nofollow"
        aria-label={`Open resume on ${safe.hostname} (new tab)`}
      >
        Open
      </a>
    </div>
  );
}
