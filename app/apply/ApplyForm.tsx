"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { ANSWER_MAX, ANSWER_MIN, answerLength } from "@/lib/apply/limits";
import type { ApplyState, SubmissionJson } from "@/lib/apply/state";
import { useAutosave, type SaveStatus } from "./useAutosave";
import { useRepoCheck, type Check } from "./useRepoCheck";
import {
  clockTime,
  hasRefusedField,
  isDeliberateConfirm,
  liveUrlError,
  percent,
  relativeTime,
  repoKey,
  topLanguages,
  type Fields,
  type Stats,
} from "./view";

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
    live_project_url: submission?.live_project_url ?? "",
    parts: submission?.parts ?? "",
    hardest_problem: submission?.hardest_problem ?? "",
  };
}

function saveText(status: SaveStatus, savedAt: string | null, inBrowser: boolean, refused: boolean): string {
  if (status === "saving") return "SAVING…";
  if (status === "retrying") return "NOT SAVED // RETRYING";
  if (status === "failed" || refused) return "NOT SAVED";
  if (!savedAt) return "NOTHING SAVED YET";
  // The clock is the visitor's, so it only exists in the browser.
  return inBrowser ? `DRAFT SAVED ${clockTime(savedAt)}` : "DRAFT SAVED";
}

interface Found {
  stats: Stats;
  owner: string;
  isFork: boolean;
}

function Evidence({ stats, owner, isFork, inBrowser }: Found & { inBrowser: boolean }) {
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
      {isFork && (
        <p className="apply-fork">
          <strong>FORK</strong>
          <span>{`this repository is a fork owned by ${owner}`}</span>
        </p>
      )}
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
  // When the first press asked for confirmation; null while not asking.
  const [armedAt, setArmedAt] = useState<number | null>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
  const confirmation = useRef<HTMLElement>(null);
  const inBrowser = useSyncExternalStore(never, () => true, () => false);
  // Fields the visitor has edited on this page.
  const touched = useRef(new Set<keyof Fields>());

  const submitted = submission?.status === "submitted";
  const readOnly = submitted || !open;

  const router = useRouter();
  const signedOut = () => router.push(SIGN_IN);

  // Saved or submitted from another tab or device: show what the server holds.
  async function showStoredSubmission() {
    const json = await fetch("/api/apply/draft")
      .then((r) => r.json())
      .catch(() => null);
    const stored: SubmissionJson | null | undefined = json?.data?.submission;
    if (!stored) return window.location.reload();
    const fields = toFields(stored);
    setSubmission(stored);
    setValues(fields);
    if (stored.status === "submitted") return setNotice("You have already submitted for this cycle.");
    autosave.reset(fields, stored.updated_at);
    if (linked && fields.repo_url !== values.repo_url) repo.typed(fields.repo_url);
    setNotice("A newer draft was saved elsewhere. It is shown now.");
  }

  const autosave = useAutosave(toFields(state.submission), state.submission?.updated_at ?? null, {
    onClosed: () => setOpen(false),
    onAlreadySubmitted: () => void showStoredSubmission(),
    onDraftChanged: () => void showStoredSubmission(),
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

  // A save sent while the previous page was closing can land after this page was rendered.
  const { reset } = autosave;
  useEffect(() => {
    if (!state.open || state.submission?.status === "submitted") return;
    let live = true;
    void fetch("/api/apply/draft")
      .then((r) => r.json())
      .then((json) => {
        const stored: SubmissionJson | null | undefined = json?.data?.submission;
        if (!live || stored?.status !== "draft" || stored.updated_at === state.submission?.updated_at) return;
        const fresh = toFields(stored);
        if (!touched.current.size) {
          setValues(fresh);
          reset(fresh, stored.updated_at);
          if (githubLogin !== null && fresh.repo_url !== restoredUrl) commit(fresh.repo_url);
          return;
        }
        // Edited fields stay; the version is kept, so a save of stale text is still refused.
        setValues((now) => {
          const next = { ...now };
          for (const key of Object.keys(fresh) as (keyof Fields)[]) if (!touched.current.has(key)) next[key] = fresh[key];
          return next;
        });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [commit, reset, restoredUrl, githubLogin, state]);

  // Drop ?github=… so a reload does not repeat the message.
  useEffect(() => {
    if (window.location.search) window.history.replaceState(null, "", "/apply");
  }, []);

  useEffect(() => {
    if (submitted) confirmation.current?.focus();
  }, [submitted]);

  function update(field: keyof Fields, value: string) {
    touched.current.add(field);
    const next = { ...values, [field]: value };
    setValues(next);
    setSubmitError("");
    setArmedAt(null);
    autosave.change(next);
    if (field === "repo_url") repo.typed(value);
  }

  const verified = repo.check.phase === "verified" && repo.check.key === repoKey(values.repo_url);
  const liveError = readOnly ? null : liveUrlError(values.live_project_url);
  const missing = [
    !linked && "link GitHub",
    linked && !verified && "verify your repository",
    ...ANSWERS.map(({ field, label }) => {
      const n = answerLength(values[field]);
      return (n < ANSWER_MIN || n > ANSWER_MAX) && `${label.toLowerCase()}: ${ANSWER_MIN}-${ANSWER_MAX} characters`;
    }),
    liveError && `live project url: ${liveError}`,
  ].filter(Boolean);
  const canSubmit = !readOnly && !submitting && missing.length === 0;
  const confirming = canSubmit && armedAt !== null;

  // `at` is the click's own timestamp, in milliseconds.
  function pressSubmit(at: number) {
    if (!canSubmit) return;
    if (armedAt === null) return setArmedAt(at);
    if (!isDeliberateConfirm(armedAt, at)) return;
    setArmedAt(null);
    void submit();
  }

  function cancelSubmit() {
    setArmedAt(null);
    submitButton.current?.focus();
  }

  async function submit() {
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

  const snapshot = (submission?.repo_snapshot ?? null) as {
    stats?: Stats;
    repo_owner?: string;
    is_fork?: boolean;
  } | null;
  let found: Found | undefined;
  if (submitted && snapshot?.stats) {
    found = { stats: snapshot.stats, owner: snapshot.repo_owner ?? "", isFork: snapshot.is_fork === true };
  } else if (!submitted && verified && repo.check.phase === "verified") {
    const { stats, owner, isFork } = repo.check;
    found = { stats, owner, isFork };
  }
  const [chip, chipReason] = chipText(repo.check);

  return (
    <form
      className="apply-column"
      // Nothing submits implicitly: only the confirm button does.
      onSubmit={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === "Escape" && confirming) cancelSubmit();
      }}
      noValidate
    >
      <header className="apply-header">
        <p className="apply-label">
          {`SUBMISSION // ${state.cycle === null ? "NO OPEN CYCLE" : `CYCLE ${String(state.cycle).padStart(2, "0")}`}`}
        </p>
        <h1 className="apply-title">Submit</h1>
        <p className="apply-label">{"SHOW THE WORK // FOUR FIELDS"}</p>
      </header>

      <p className="apply-notice" role="status" hidden={!notice}>
        {notice}
      </p>

      {submitted && (
        <section
          ref={confirmation}
          tabIndex={-1}
          className="apply-confirm"
          aria-labelledby="apply-confirm-title"
        >
          <h2 id="apply-confirm-title" className="apply-label">
            SUBMISSION RECEIVED
          </h2>
          <p className="apply-id">{submission.submission_id}</p>
          <p className="apply-label">
            STATUS: <strong>SUBMITTED</strong>
          </p>
        </section>
      )}
      {!open && !submitted && (
        <p className="apply-notice" role="status">
          Applications are closed.
          {submission
            ? " This draft was not submitted."
            : " Nothing was submitted."}
        </p>
      )}

      <div className="apply-identity">
        <div>
          <p className="apply-label">SUBMITTING AS</p>
          <p className="apply-name">{identity.name}</p>
          {identity.line !== identity.name && (
            <p className="apply-meta">{identity.line}</p>
          )}
        </div>
        <p className="apply-label" role="status">
          {submitted
            ? "SUBMITTED"
            : saveText(autosave.status, autosave.savedAt, inBrowser, hasRefusedField(values))}
        </p>
      </div>

      <section className="apply-step">
        <span className="apply-numeral" aria-hidden="true">
          01
        </span>
        <div>
          <div className="apply-field-label-row">
            <label className="apply-label" htmlFor="repo_url">GITHUB URL</label>
            {linked && !readOnly && githubLogin && (
              <span className="apply-linked">
                {`linked as ${githubLogin} · `}<a href="/api/github/link">relink</a>
              </span>
            )}
          </div>
          <p className="apply-help" id="repo_url-help">
            {"// a public repository of a project you built or contributed to"}
          </p>
          {!linked && !readOnly && (
            <div className="apply-link">
              {/* A full navigation: this API route redirects to GitHub. */}
              <a className="apply-button" href="/api/github/link">
                LINK GITHUB
              </a>
              <p className="apply-help">
                {
                  "// step one: prove which commits are yours. the field unlocks after."
                }
              </p>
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
          {!readOnly && repo.check.phase !== "idle" && (
            <div id="repo_url-status" className="apply-status" role="status" data-phase={repo.check.phase}>
              <span className="apply-chip">{chip}</span>
              <span>{chipReason}</span>
              {linked && repo.check.phase === "error" && repo.check.retry && (
                <button
                  type="button"
                  className="apply-text-button"
                  onClick={() => repo.commit(values.repo_url, true)}
                >
                  CHECK AGAIN
                </button>
              )}
            </div>
          )}
          <div className="apply-live-field">
            <div className="apply-field-label-row">
              <label className="apply-label" htmlFor="live_project_url">LIVE PROJECT URL</label>
              <span className="apply-optional" id="live_project_url-help">OPTIONAL</span>
            </div>
            <input
              id="live_project_url"
              className="apply-input"
              type="url"
              inputMode="url"
              autoComplete="url"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="https://your-project.example"
              value={values.live_project_url}
              readOnly={readOnly}
              aria-describedby="live_project_url-help live_project_url-error"
              aria-invalid={liveError !== null}
              onChange={(e) => update("live_project_url", e.target.value)}
            />
            {/* The rest of the draft still saves; only this field waits. */}
            <p className="apply-help" id="live_project_url-error" aria-live="polite" hidden={!liveError}>
              {liveError}
            </p>
            {submitted && submission.live_project_url && (
              <p className="apply-help"><a href={submission.live_project_url} target="_blank" rel="noreferrer">OPEN LIVE PROJECT ↗</a></p>
            )}
          </div>
          {found && <Evidence {...found} inBrowser={inBrowser} />}
        </div>
      </section>

      {ANSWERS.map(({ field, number, label, help, placeholder }) => {
        const length = answerLength(values[field]);
        const over = length - ANSWER_MAX;
        return (
          <section className="apply-step" key={field}>
            <span className="apply-numeral" aria-hidden="true">
              {number}
            </span>
            <div>
              <label className="apply-label" htmlFor={field}>
                {label}
              </label>
              <p className="apply-help" id={`${field}-help`}>
                {help}
              </p>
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
              <p
                id={`${field}-count`}
                className="apply-count"
                aria-live="polite"
                data-over={over > 0}
              >
                {length}/{ANSWER_MAX} ·{" "}
                {over > 0 ? `OVER BY ${over}, NOT SAVED` : `MIN ${ANSWER_MIN}`}
              </p>
            </div>
          </section>
        );
      })}

      <footer className="apply-footer">
        <p className="apply-label">
          {"SUBMIT IS FINAL // OPEN UNTIL DEADLINE"}
        </p>
        {!readOnly && (
          <div className="apply-actions">
            {confirming && (
              <button
                type="button"
                className="apply-button apply-button-quiet"
                onClick={cancelSubmit}
              >
                CANCEL
              </button>
            )}
            <button
              ref={submitButton}
              type="button"
              className="apply-button"
              disabled={!canSubmit}
              aria-describedby="apply-missing"
              onClick={(e) => pressSubmit(e.timeStamp)}
              onKeyDown={(e) => {
                if (e.repeat && (e.key === "Enter" || e.key === " "))
                  e.preventDefault();
              }}
            >
              {submitting
                ? "CHECKING…"
                : confirming
                  ? "CONFIRM · FINAL"
                  : "SUBMIT →"}
            </button>
          </div>
        )}
      </footer>
      {/* Announced by screen readers when it changes. */}
      <p
        id="apply-missing"
        className="apply-help"
        role="status"
        aria-live="polite"
      >
        {confirming
          ? "// submitting is final: you cannot edit afterwards. press confirm, or cancel (escape)."
          : !readOnly && missing.length > 0
            ? `// to submit: ${missing.join(" · ")}`
            : ""}
      </p>
      <p className="apply-error" role="alert" hidden={!submitError}>
        {submitError}
      </p>
    </form>
  );
}
