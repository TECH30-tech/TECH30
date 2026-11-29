"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { ANSWER_MAX, ANSWER_MIN, answerLength } from "@/lib/apply/limits";
import type { ApplyState, SubmissionJson } from "@/lib/apply/state";
import { useAutosave, type SaveStatus } from "./useAutosave";
import { useRepoCheck, type Check } from "./useRepoCheck";
import { clockTime, percent, relativeTime, repoKey, topLanguages, type Fields, type Stats } from "./view";

interface Props {
  state: ApplyState;
  identity: { name: string; line: string };
  githubLogin: string | null;
  notice: string | null;
}

const ANSWERS = [
  {
    field: "parts",
    number: "02",
    label: "YOUR PARTS",
    help: "// which parts did YOU build? name modules, features, files.",
    placeholder: undefined,
  },
  {
    field: "hardest_problem",
    number: "03",
    label: "HARDEST PROBLEM YOU SOLVED",
    help: "// one problem, in your own words",
    placeholder: "What broke. What you tried first. What actually worked.",
  },
] as const;

const SIGN_IN = "/login?redirectTo=/apply";
const never = () => () => {};

function toFields(submission: SubmissionJson | null): Fields {
  return {
    repo_url: submission?.repo_url ?? "",
    parts: submission?.parts ?? "",
    hardest_problem: submission?.hardest_problem ?? "",
  };
}

function saveText(status: SaveStatus, savedAt: string | null, inBrowser: boolean): string {
  if (status === "saving") return "SAVING…";
  if (status === "retrying") return "NOT SAVED // RETRYING";
  if (status === "failed") return "NOT SAVED";
  if (!savedAt) return "NOTHING SAVED YET";
  // The clock is the visitor's, so it only exists in the browser.
  return inBrowser ? `DRAFT SAVED ${clockTime(savedAt)}` : "DRAFT SAVED";
}

function Evidence({ stats, inBrowser }: { stats: Stats; inBrowser: boolean }) {
  const contributors = stats.contributors.length;
  const items = [
    ["COMMITS", String(stats.total_commits)],
    ["CONTRIBUTORS", contributors >= 100 ? "100+" : contributors ? String(contributors) : "—"],
    ["LANGUAGES", topLanguages(stats.languages)],
    ["LAST COMMIT", inBrowser ? relativeTime(stats.last_pushed_at) : "—"],
  ];
  const share = `${stats.account_commits} / ${stats.total_commits} · ${percent(stats.commit_share)}`;
  return (
    <div className="apply-evidence">
      <dl>
        {items.map(([term, value]) => (
          <div key={term}>
            <dt className="apply-label">{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="apply-share">
        <span className="apply-label">YOUR SHARE OF COMMITS</span>
        <span>{share}</span>
      </div>
      <div className="apply-bar" aria-hidden="true">
        <span style={{ width: `${Math.min(100, stats.commit_share * 100)}%` }} />
      </div>
    </div>
  );
}

function chipText(check: Check): [string, string] {
  if (check.phase === "checking") return ["CHECKING", check.note];
  if (check.phase === "verified") return ["VERIFIED", "You have commits in this repository."];
  if (check.phase === "error") return ["ERROR", check.reason];
  return ["IDLE", "Waiting for a repository."];
}

export function ApplyForm({ state, identity, githubLogin, notice: initialNotice }: Props) {
  const [submission, setSubmission] = useState(state.submission);
  const [values, setValues] = useState(() => toFields(state.submission));
  const [open, setOpen] = useState(state.open);
  const [linked, setLinked] = useState(githubLogin !== null);
  const [notice, setNotice] = useState(initialNotice);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const confirmation = useRef<HTMLElement>(null);
  const inBrowser = useSyncExternalStore(never, () => true, () => false);

  const submitted = submission?.status === "submitted";
  const readOnly = submitted || !open;

  const router = useRouter();
  const signedOut = () => router.push(SIGN_IN);

  // Submitted from another tab or device: show what the server holds.
  async function showStoredSubmission() {
    const json = await fetch("/api/apply/draft")
      .then((r) => r.json())
      .catch(() => null);
    const stored: SubmissionJson | null | undefined = json?.data?.submission;
    if (!stored) return window.location.reload();
    setSubmission(stored);
    setValues(toFields(stored));
    setNotice("You have already submitted for this cycle.");
  }

  const autosave = useAutosave(toFields(state.submission), state.submission?.updated_at ?? null, {
    onClosed: () => setOpen(false),
    onAlreadySubmitted: () => void showStoredSubmission(),
    onSignedOut: signedOut,
  });
  const repo = useRepoCheck({ onUnlinked: () => setLinked(false), onSignedOut: signedOut });

  // Check a restored repository once.
  const { commit } = repo;
  const restoredUrl = state.submission?.repo_url;
  useEffect(() => {
    if (!state.open || state.submission?.status === "submitted" || githubLogin === null || !restoredUrl) return;
    const timer = setTimeout(() => commit(restoredUrl), 0);
    return () => clearTimeout(timer);
  }, [commit, restoredUrl, githubLogin, state]);

  // Drop ?github=… so a reload does not repeat the message.
  useEffect(() => {
    if (window.location.search) window.history.replaceState(null, "", "/apply");
  }, []);

  useEffect(() => {
    if (submitted) confirmation.current?.focus();
  }, [submitted]);

  function update(field: keyof Fields, value: string) {
    const next = { ...values, [field]: value };
    setValues(next);
    setSubmitError("");
    autosave.change(next);
    if (field === "repo_url") repo.typed(value);
  }

  const verified = repo.check.phase === "verified" && repo.check.key === repoKey(values.repo_url);
  const missing = [
    !linked && "link GitHub",
    linked && !verified && "verify your repository",
    ...ANSWERS.map(({ field, label }) => {
      const n = answerLength(values[field]);
      return (n < ANSWER_MIN || n > ANSWER_MAX) && `${label.toLowerCase()}: ${ANSWER_MIN}-${ANSWER_MAX} characters`;
    }),
  ].filter(Boolean);
  const canSubmit = !readOnly && !submitting && missing.length === 0;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setSubmitError("");
    await autosave.stop();
    const response = await fetch("/api/apply/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    }).catch(() => null);
    const json = await response?.json().catch(() => null);
    setSubmitting(false);

    if (response?.ok && json?.data) {
      setNotice(null);
      setSubmission(json.data.submission);
      setValues(toFields(json.data.submission));
      return;
    }
    const code: string = json?.error?.code ?? "";
    const message: string = json?.error?.message ?? "Could not reach the server. Try again.";
    if (response?.status === 401) return signedOut();
    if (code === "already_submitted") return showStoredSubmission();
    autosave.resume();
    if (code === "applications_closed") return setOpen(false);
    if (code === "github_not_linked") setLinked(false);
    if (["repo_not_found", "repo_private", "not_contributor"].includes(code)) repo.fail(message);
    setSubmitError(message);
  }

  const snapshot = (submission?.repo_snapshot ?? null) as { stats?: Stats } | null;
  const stats = submitted ? snapshot?.stats : verified && repo.check.phase === "verified" ? repo.check.stats : undefined;
  const [chip, chipReason] = chipText(repo.check);

  return (
    <form className="apply-column" onSubmit={submit} noValidate>
      <header className="apply-header">
        <p className="apply-label">
          {`SUBMISSION // ${state.cycle === null ? "NO OPEN CYCLE" : `CYCLE ${String(state.cycle).padStart(2, "0")}`}`}
        </p>
        <h1 className="apply-title">Submit</h1>
        <p className="apply-label">{"SHOW THE WORK // THREE FIELDS"}</p>
      </header>

      <p className="apply-notice" role="status" hidden={!notice}>
        {notice}
      </p>

      {submitted && (
        <section ref={confirmation} tabIndex={-1} className="apply-confirm" aria-labelledby="apply-confirm-title">
          <h2 id="apply-confirm-title" className="apply-label">SUBMISSION RECEIVED</h2>
          <p className="apply-id">{submission.submission_id}</p>
          <p className="apply-label">STATUS: <strong>SUBMITTED</strong></p>
        </section>
      )}
      {!open && !submitted && (
        <p className="apply-notice" role="status">
          Applications are closed.{submission ? " This draft was not submitted." : " Nothing was submitted."}
        </p>
      )}

      <div className="apply-identity">
        <div>
          <p className="apply-label">SUBMITTING AS</p>
          <p className="apply-name">{identity.name}</p>
          {identity.line !== identity.name && <p className="apply-meta">{identity.line}</p>}
        </div>
        <p className="apply-label" role="status">
          {submitted ? "SUBMITTED" : saveText(autosave.status, autosave.savedAt, inBrowser)}
        </p>
      </div>

      <section className="apply-step">
        <span className="apply-numeral" aria-hidden="true">01</span>
        <div>
          <label className="apply-label" htmlFor="repo_url">GITHUB URL</label>
          <p className="apply-help" id="repo_url-help">{"// a public repository you have committed to"}</p>
          {!linked && !readOnly && (
            <div className="apply-link">
              {/* A full navigation: this API route redirects to GitHub. */}
              <a className="apply-button" href="/api/github/link">LINK GITHUB</a>
              <p className="apply-help">{"// step one: prove which commits are yours. the field unlocks after."}</p>
            </div>
          )}
          <input
            id="repo_url"
            className="apply-input"
            type="text"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="github.com/owner/repo"
            value={values.repo_url}
            disabled={!linked && !readOnly}
            readOnly={readOnly}
            aria-describedby="repo_url-help repo_url-status"
            aria-invalid={!readOnly && repo.check.phase === "error"}
            onChange={(e) => update("repo_url", e.target.value)}
            onBlur={() => !readOnly && linked && repo.commit(values.repo_url)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault(); // Enter checks the repository; it never submits.
              if (!readOnly && linked) repo.commit(values.repo_url, true);
            }}
          />
          {!readOnly && (
            <div id="repo_url-status" className="apply-status" role="status" data-phase={linked ? repo.check.phase : "idle"}>
              <span className="apply-chip">{linked ? chip : "LOCKED"}</span>
              <span>{linked ? chipReason : "Link GitHub to enter a repository."}</span>
              {linked && repo.check.phase === "error" && repo.check.retry && (
                <button type="button" className="apply-text-button" onClick={() => repo.commit(values.repo_url, true)}>
                  CHECK AGAIN
                </button>
              )}
            </div>
          )}
          {linked && !readOnly && githubLogin && (
            <p className="apply-help">
              {`// linked as ${githubLogin} · `}<a href="/api/github/link">relink</a>
            </p>
          )}
          {stats && <Evidence stats={stats} inBrowser={inBrowser} />}
        </div>
      </section>

      {ANSWERS.map(({ field, number, label, help, placeholder }) => {
        const length = answerLength(values[field]);
        const over = length - ANSWER_MAX;
        return (
          <section className="apply-step" key={field}>
            <span className="apply-numeral" aria-hidden="true">{number}</span>
            <div>
              <label className="apply-label" htmlFor={field}>{label}</label>
              <p className="apply-help" id={`${field}-help`}>{help}</p>
              <textarea
                id={field}
                className="apply-input"
                rows={7}
                placeholder={placeholder}
                value={values[field]}
                readOnly={readOnly}
                aria-describedby={`${field}-help ${field}-count`}
                aria-invalid={!readOnly && over > 0}
                onChange={(e) => update(field, e.target.value)}
              />
              <p id={`${field}-count`} className="apply-count" aria-live="polite" data-over={over > 0}>
                {length}/{ANSWER_MAX} · {over > 0 ? `OVER BY ${over}, NOT SAVED` : `MIN ${ANSWER_MIN}`}
              </p>
            </div>
          </section>
        );
      })}

      <footer className="apply-footer">
        <p className="apply-label">{"ONE SUBMISSION PER ACCOUNT // EDITABLE UNTIL DEADLINE"}</p>
        {!readOnly && (
          <button type="submit" className="apply-button" disabled={!canSubmit} aria-describedby="apply-missing">
            {submitting ? "CHECKING…" : "SUBMIT →"}
          </button>
        )}
      </footer>
      <p id="apply-missing" className="apply-help" aria-live="polite">
        {!readOnly && missing.length > 0 ? `// to submit: ${missing.join(" · ")}` : ""}
      </p>
      <p className="apply-error" role="alert" hidden={!submitError}>
        {submitError}
      </p>
    </form>
  );
}
