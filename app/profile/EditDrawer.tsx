"use client";
import { Fragment, useEffect, useRef, useState } from "react";
import { SigilAvatar } from "../components/SigilAvatar";
import { openDrawerEntry } from "./drawerHistory";
import { initialFocusReturn, stepFocusReturn } from "./focusReturn";
import { SUMMARY_MAX } from "@/lib/constants";
import { resumeUrlError } from "@/lib/resume-link";

export const YEAR_OPTS = ["1ST", "2ND", "3RD", "4TH", "ALUMNI"];
const BRANCH_OPTS = ["CSE", "IT", "ECE", "EEE", "MECH", "CIVIL", "DESIGN", "OTHER"];
const ROLE_OPTS = [
  "WEB DEV", "ANDROID", "CYBERSEC", "UI/UX", "ML/AI", "GAME DEV", "CLOUD", "OTHER",
];

export interface FormState {
  name: string;
  headline: string;
  bio: string;
  branch: string;
  year: string;
  role: string;
  links: string[];
  resumeUrl: string;
}

interface Props {
  form: FormState;
  onChange: React.Dispatch<React.SetStateAction<FormState>>;
  dirty: boolean;
  saving: boolean;
  error: string;
  sigilCells: boolean[];
  // True while the sigil editor sits on top of the drawer.
  covered: boolean;
  onChangeSigil: () => void;
  onSave: () => void;
  // Closes the drawer and drops unsaved values.
  onClose: () => void;
}

const FOCUSABLE = "button:not(:disabled), input, textarea, select";

export function EditDrawer({
  form, onChange, dirty, saving, error, sigilCells, covered, onChangeSigil, onSave, onClose,
}: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const sigilBtnRef = useRef<HTMLButtonElement>(null);
  const focusReturnRef = useRef(initialFocusReturn);
  // "kept" = the user backed out of the discard prompt, so CANCEL takes focus again.
  const [discard, setDiscard] = useState<"idle" | "asking" | "kept">("idle");

  // Shown once the field has been left, so typing is not interrupted.
  const [resumeTouched, setResumeTouched] = useState(false);
  const resumeValue = form.resumeUrl.trim();
  const resumeError = resumeValue ? resumeUrlError(resumeValue) : null;
  const showResumeError = resumeTouched && resumeError;

  function requestClose() {
    if (saving) return;
    if (dirty) setDiscard("asking");
    else onClose();
  }

  // Browser Back: closes a clean drawer, asks first if there are changes.
  const onBackRef = useRef<() => boolean>(() => false);
  useEffect(() => {
    onBackRef.current = () => {
      // Ignored under the sigil editor and during a save.
      if (covered || saving) return true;
      requestClose();
      return dirty;
    };
  });
  useEffect(() => openDrawerEntry(() => onBackRef.current()), []);

  useEffect(() => {
    nameRef.current?.focus();
    // body, not html: body's overflow is what reaches the viewport here.
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  // Also waits out a save: the button is disabled while it runs.
  useEffect(() => {
    const step = stepFocusReturn(focusReturnRef.current, { covered, saving });
    focusReturnRef.current = step.state;
    if (step.focus) sigilBtnRef.current?.focus();
  }, [covered, saving]);

  useEffect(() => {
    if (covered) return; // the sigil editor handles its own Escape
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        requestClose();
        return;
      }
      if (e.key !== "Tab") return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const items = dialog.querySelectorAll<HTMLElement>(FOCUSABLE);
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const outside = !dialog.contains(active);
      if (e.shiftKey && (outside || active === first)) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && (outside || active === last)) {
        e.preventDefault();
        first?.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  function chips(key: "branch" | "year", legend: string, options: string[]) {
    return (
      <fieldset className={`profile-field profile-chips-${key}`} disabled={saving}>
        <legend>{legend}</legend>
        <div className="t30-enroll-chips">
          {options.map((opt) => (
            <button
              key={opt}
              type="button"
              aria-pressed={form[key] === opt}
              className={`t30-enroll-chip${form[key] === opt ? " t30-sel" : ""}`}
              onClick={() => onChange((f) => ({ ...f, [key]: f[key] === opt ? "" : opt }))}
            >
              {opt === "ALUMNI" ? "ALUM" : opt}
            </button>
          ))}
        </div>
      </fieldset>
    );
  }

  // A saved role outside the list stays selectable, so saving does not change it.
  const roles = form.role && !ROLE_OPTS.includes(form.role) ? [form.role, ...ROLE_OPTS] : ROLE_OPTS;

  return (
    <>
      <div className="profile-backdrop" onClick={() => !dirty && requestClose()} />
      <div
        ref={dialogRef}
        className="profile-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-drawer-title"
        inert={covered}
      >
        <div className="profile-drawer-head">
          <h2 id="profile-drawer-title">{"// EDITING NODE"}</h2>
          <button type="button" className="profile-close" aria-label="Close" disabled={saving} onClick={requestClose}>
            ✕
          </button>
        </div>

        <div className="profile-drawer-body">
          <div className="profile-sigil-row">
            <SigilAvatar cells={sigilCells} />
            <span className="profile-label">SIGIL</span>
            <button type="button" className="t30-btn profile-btn" ref={sigilBtnRef} disabled={saving} onClick={onChangeSigil}>
              <span>Change sigil</span>
            </button>
          </div>

          <div className="profile-field">
            <label htmlFor="profile-name">NAME</label>
            <input
              id="profile-name"
              ref={nameRef}
              type="text"
              readOnly={saving}
              value={form.name}
              onChange={(e) => onChange((f) => ({ ...f, name: e.target.value }))}
            />
          </div>
          <div className="profile-field">
            <label htmlFor="profile-headline">HEADLINE</label>
            <input
              id="profile-headline"
              type="text"
              readOnly={saving}
              value={form.headline}
              onChange={(e) => onChange((f) => ({ ...f, headline: e.target.value }))}
            />
          </div>
          <div className="profile-field">
            <label htmlFor="profile-bio">PROFESSIONAL SUMMARY</label>
            <textarea
              id="profile-bio"
              rows={5}
              maxLength={SUMMARY_MAX}
              aria-describedby="profile-bio-count"
              readOnly={saving}
              value={form.bio}
              onChange={(e) => onChange((f) => ({ ...f, bio: e.target.value }))}
            />
            <div id="profile-bio-count" className="profile-count">{form.bio.length}/{SUMMARY_MAX}</div>
          </div>

          <div className="profile-field">
            <label htmlFor="profile-resume">RESUME LINK</label>
            <input
              id="profile-resume"
              type="url"
              inputMode="url"
              placeholder="https://"
              aria-invalid={showResumeError ? true : undefined}
              aria-describedby={`profile-resume-hint${showResumeError ? " profile-resume-error" : ""}`}
              readOnly={saving}
              value={form.resumeUrl}
              onBlur={() => setResumeTouched(true)}
              onChange={(e) => onChange((f) => ({ ...f, resumeUrl: e.target.value }))}
            />
            <div id="profile-resume-hint" className="profile-hint">
              Link to your resume, for example a Drive or Notion link. Set sharing to &apos;anyone with the link can view&apos;.
            </div>
            {showResumeError && (
              <div id="profile-resume-error" className="profile-hint profile-err" role="alert">{resumeError}</div>
            )}
          </div>

          {chips("branch", "BRANCH", BRANCH_OPTS)}
          {chips("year", "YEAR", YEAR_OPTS)}

          <div className="profile-field">
            <label htmlFor="profile-role">ROLE</label>
            <select
              id="profile-role"
              disabled={saving}
              value={form.role}
              onChange={(e) => onChange((f) => ({ ...f, role: e.target.value }))}
            >
              <option value="">—</option>
              {roles.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>

          <fieldset className="profile-field" disabled={saving}>
            <legend>LINKS</legend>
            {form.links.map((link, i) => (
              <div key={i} className="profile-link-row">
                <input
                  type="url"
                  aria-label={`Link ${i + 1}`}
                  value={link}
                  onChange={(e) => {
                    const links = [...form.links];
                    links[i] = e.target.value;
                    onChange((f) => ({ ...f, links }));
                  }}
                  placeholder="https://"
                />
                <button
                  type="button"
                  className="profile-close"
                  onClick={() => onChange((f) => ({ ...f, links: f.links.filter((_, idx) => idx !== i) }))}
                  aria-label="remove link"
                >
                  ×
                </button>
              </div>
            ))}
            {form.links.length < 3 && (
              <button
                type="button"
                className="t30-btn profile-btn"
                onClick={() => onChange((f) => ({ ...f, links: [...f.links, ""] }))}
              >
                <span>+ Add link</span>
              </button>
            )}
          </fieldset>
        </div>

        <div className="profile-drawer-foot">
          {/* keyed: new buttons mount on each swap, so autoFocus applies */}
          {discard === "asking" ? (
            <Fragment key="ask">
              <span className="profile-foot-note" role="alert">Discard changes?</span>
              <button type="button" className="t30-btn profile-btn" onClick={onClose}>
                <span>Discard</span>
              </button>
              <button type="button" className="t30-btn profile-btn" autoFocus onClick={() => setDiscard("kept")}>
                <span>Keep editing</span>
              </button>
            </Fragment>
          ) : (
            <Fragment key="edit">
              <span className={`profile-foot-note${error ? " profile-err" : ""}`} role="status">
                {saving ? "Saving…" : error || (dirty ? "Unsaved changes" : "")}
              </span>
              <button type="button" className="t30-btn profile-btn" autoFocus={discard === "kept"} disabled={saving} onClick={requestClose}>
                <span>Cancel</span>
              </button>
              <button type="button" className="t30-btn t30-primary profile-btn" disabled={!dirty || saving || Boolean(showResumeError)} onClick={onSave}>
                <span>Save node</span>
              </button>
            </Fragment>
          )}
        </div>
      </div>
    </>
  );
}
