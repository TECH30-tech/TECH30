"use client";
import { useEffect, useRef, useState } from "react";
import { useScramble } from "../hooks/useScramble";
import { genIdentity } from "../lib/identity";
import { formatIssuedDate } from "../lib/utils";
import { drawCard } from "../lib/canvas";
import { BRAND_DOMAIN, BRAND_HANDLE_PREFIX } from "../lib/constants";
import { Navbar } from "../components/Navbar";
import { SigilAvatar } from "../components/SigilAvatar";
import { SigilEditor } from "./SigilEditor";
import { EditDrawer, YEAR_OPTS, type FormState } from "./EditDrawer";
import { SummaryText } from "./SummaryText";
import { ResumeLink } from "../components/ResumeLink";
import { resumeUrlError, safeResumeUrl } from "@/lib/resume-link";
import { linkError } from "@/lib/profile-link";
import type { ProfileJson } from "@/lib/profile";
import "./profile.css";

interface Member {
  name: string;
  email: string;
  branch: string;
  year: string;
  role: string;
  issued: number;
  memberId?: string;
  handle?: string;
  cohort?: number;
  avatarUrl?: string;
  customSigil?: boolean[];
}

const SAMPLE: Member = {
  name: "AARAV SHARMA",
  email: "aarav@signal.in",
  branch: "CSE",
  year: "3RD",
  role: "BUILDER",
  issued: Date.now(),
};

type SaveState = "idle" | "saving" | "saved" | "error";

const EMPTY_FORM: FormState = {
  name: "", headline: "", bio: "", branch: "", year: "", role: "", links: [], resumeUrl: "",
};

function toForm(p: ProfileJson): FormState {
  return {
    name: p.name || "",
    headline: p.headline || "",
    bio: p.bio || "",
    branch: p.branch || "",
    year: p.year ? (YEAR_OPTS[p.year - 1] ?? "") : "",
    role: p.role || "",
    links: p.links || [],
    resumeUrl: p.resume_url || "",
  };
}

function Skel({ w, h }: { w: string; h: string }) {
  return <span className="t30-skel" style={{ width: w, height: h }} />;
}

function Val({ children }: { children: React.ReactNode }) {
  return <span style={{ animation: "t30-fadein 0.3s ease forwards" }}>{children}</span>;
}

export default function ProfileClient({
  isAdmin,
  initialProfile,
}: {
  isAdmin?: boolean;
  initialProfile: ProfileJson;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const hashSigilRef = useRef<boolean[]>([]);
  const customizeRef = useRef<HTMLButtonElement>(null);
  const [member, setMember] = useState<Member>(SAMPLE);
  const [idData, setIdData] = useState({ memberId: "", handle: "", cohort: 0, hash: 0 });
  const [sigilCells, setSigilCells] = useState<boolean[]>([]);
  const [barWidths, setBarWidths] = useState<{ w: number; faint: boolean }[]>([]);
  const [dstr, setDstr] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [copyLabel, setCopyLabel] = useState("⧉");
  const [dlLabel, setDlLabel] = useState("PNG ↓");
  const [dlScramKey, setDlScramKey] = useState(0);
  const [editorOpen, setEditorOpen] = useState(false);

  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [savedForm, setSavedForm] = useState<FormState>(EMPTY_FORM);
  const [editing, setEditing] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [saveError, setSaveError] = useState("");
  const [memberStatus, setMemberStatus] = useState<string>("");
  const scrambledDl = useScramble("Download Member Card", dlScramKey, 280);

  useEffect(() => {
    async function load() {
      try {
        const profile = initialProfile;
        if (!profile?.email) {
          setTimeout(() => setLoaded(true), 380);
          return;
        }

        const M: Member = {
          name: profile.name || "",
          email: profile.email,
          branch: profile.branch || "",
          year: profile.year ? String(profile.year) : "",
          role: profile.role || "",
          issued: profile.created_at ? new Date(profile.created_at).getTime() : Date.now(),
          avatarUrl: profile.avatar_url ?? undefined,
          customSigil: profile.custom_sigil,
          // Real public id, so the card matches /v/<memberId> from first paint.
          memberId: profile.membership_id ?? undefined,
        };
        setMember(M);
        setMemberStatus(profile.status || "");

        const idg = genIdentity(M.name || profile.email, M.email);
        const memberId = M.memberId || idg.memberId;
        const handle = memberId
          ? `${BRAND_HANDLE_PREFIX}${memberId}`
          : M.handle || idg.handle;
        const cohort = M.cohort || idg.cohort;
        const H = idg.hash;

        setIdData({ memberId, handle, cohort, hash: H });

        const initial = toForm(profile);
        setForm(initial);
        setSavedForm(initial);

        // sigil (5x5 mirrored from hash)
        const cells: boolean[] = [];
        for (let r = 0; r < 5; r++) {
          for (let c = 0; c < 5; c++) {
            const src = c < 3 ? c : 4 - c;
            cells.push(((H >> (r * 3 + src)) & 1) === 1);
          }
        }
        hashSigilRef.current = cells;
        setSigilCells(M.customSigil?.length === 25 ? M.customSigil : cells);

        // barcode (deterministic from hash)
        const bars: { w: number; faint: boolean }[] = [];
        let seed = H;
        for (let i = 0; i < 42; i++) {
          seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
          bars.push({ w: 1 + (seed % 4), faint: seed % 3 === 0 });
        }
        setBarWidths(bars);

        setDstr(formatIssuedDate(M.issued || Date.now()));
      } catch {
        // leave the sample card in place if anything fails
      } finally {
        setTimeout(() => setLoaded(true), 380);
      }
    }

    load();
  }, []);

  // Resolves to the saved values, or null if nothing was saved.
  async function saveProfile(override?: Partial<FormState & { customSigil?: boolean[] }>) {
    const base = { ...form, ...override };
    const name = base.name.trim();
    if (name.length < 2) {
      setSaveError("Name is required");
      setSaveState("error");
      return null;
    }

    const resumeUrl = base.resumeUrl.trim();
    const links = base.links.map((l) => l.trim());
    // Checked here, before empty rows are dropped, so the number matches the row on screen.
    const fieldError =
      (resumeUrl ? resumeUrlError(resumeUrl) : null) ??
      links.map((l, i) => (l ? linkError(l, i + 1) : null)).find(Boolean);
    if (fieldError) {
      setSaveError(fieldError);
      setSaveState("error");
      return null;
    }

    // ALUMNI is the fifth option and is stored as year 5.
    const yearNum = YEAR_OPTS.indexOf(base.year) + 1;
    const payload: Record<string, unknown> = { name };
    if (base.headline.trim()) payload.headline = base.headline.trim();
    else payload.headline = null;
    if (base.bio.trim()) payload.bio = base.bio.trim();
    else payload.bio = null;
    if (base.branch) payload.branch = base.branch;
    else payload.branch = null;
    if (yearNum) payload.year = yearNum;
    else payload.year = null;
    if (base.role) payload.role = base.role;
    else payload.role = null;
    payload.links = links.filter(Boolean);
    if (override?.customSigil !== undefined) payload.custom_sigil = override.customSigil;
    payload.resume_url = resumeUrl || null;

    setSaveState("saving");
    setSaveError("");
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error?.message || "Save failed");

      const p = json?.data;
      if (p) {
        setMember((prev) => ({
          ...prev,
          name: p.name || prev.name,
          branch: p.branch || "",
          year: p.year ? String(p.year) : "",
          role: p.role || "",
          avatarUrl: p.avatar_url || prev.avatarUrl,
          customSigil: p.custom_sigil?.length === 25 ? p.custom_sigil : prev.customSigil,
        }));
        setMemberStatus(p.status || "");
        if (p.membership_id) {
          setIdData((prev) => ({
            ...prev,
            memberId: p.membership_id,
            handle: `${BRAND_HANDLE_PREFIX}${p.membership_id}`,
          }));
        }
        setSigilCells(
          p.custom_sigil?.length === 25 ? p.custom_sigil : hashSigilRef.current
        );
      }
      const saved = p ? toForm(p) : base;
      setSavedForm(saved);
      setSaveState("saved");
      setTimeout(() => setSaveState((s) => (s === "saved" ? "idle" : s)), 1500);
      return saved;
    } catch (err) {
      setSaveState("error");
      setSaveError(err instanceof Error ? err.message : "Save failed");
      return null;
    }
  }

  const dirty = editing && JSON.stringify(form) !== JSON.stringify(savedForm);
  const saving = saveState === "saving";

  // Covers reload, tab close and the plain <a> back link.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const wasEditingRef = useRef(false);
  useEffect(() => {
    if (!editing && wasEditingRef.current) customizeRef.current?.focus();
    wasEditingRef.current = editing;
  }, [editing]);

  function startEditing() {
    setForm(savedForm);
    setSaveState("idle");
    setEditing(true);
  }

  function stopEditing(values: FormState) {
    setForm(values);
    setEditing(false);
  }

  function discardChanges() {
    setSaveState("idle");
    stopEditing(savedForm);
  }

  async function handleSave() {
    const saved = await saveProfile();
    if (saved) stopEditing(saved);
  }

  async function downloadCard() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    setDlLabel("RENDERING…");
    try {
      await document.fonts.load('72px "Anton"');
      await document.fonts.load('700 26px "Space Mono"');
      await document.fonts.load('400 16px "Space Mono"');
      await document.fonts.ready;
    } catch {}

    const fullMember = {
      ...member,
      memberId: idData.memberId,
      handle: idData.handle,
      cohort: idData.cohort,
    };

    drawCard(ctx, fullMember, dstr, sigilCells, barWidths);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `tech30-${idData.memberId || "card"}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      setDlLabel("PNG ↓");
    }, "image/png");
  }

  function handleCardMove(e: React.MouseEvent<HTMLDivElement>) {
    const el = cardRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.setProperty("--rx", `${(0.5 - y) * 12}deg`);
    el.style.setProperty("--ry", `${(x - 0.5) * 12}deg`);
    el.style.setProperty("--cx", `${x * 100}%`);
    el.style.setProperty("--cy", `${y * 100}%`);
    el.classList.add("t30-card-alive");
  }

  function handleCardLeave() {
    const el = cardRef.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    el.classList.remove("t30-card-alive");
  }

  function copyHandle() {
    const txt = idData.handle;
    const done = () => {
      setCopyLabel("COPIED");
      setTimeout(() => setCopyLabel("⧉"), 1600);
    };
    if (navigator.clipboard) {
      navigator.clipboard.writeText(txt).then(done).catch(done);
    } else {
      done();
    }
  }

  const grainBg = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='240'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`;

  return (
    <>
      {/* inert while the edit drawer is open */}
      <div inert={editing}>
      <Navbar isAdmin={isAdmin} />

      <main className="profile-page">
        <div className="profile-container">
          <div className="profile-content">
            <div className="profile-intro t30-reveal" style={{ "--d": "0.18s" } as React.CSSProperties}>
              <a className="profile-back" href="/">← TRANSMISSION</a>
              <header className="profile-header">
                <h1 className="profile-head">YOU&apos;RE <span className="profile-accent">IN.</span></h1>
                <p className="profile-sub">
                  <span className="profile-accent" aria-hidden>●</span> Node live. Most channels are still locked; they open in sequence.
                </p>
              </header>
            </div>

            <div className="profile-card-col">
              {/* membership card */}
              <div className="t30-card profile-card t30-reveal" ref={cardRef} style={{ "--d": "0.05s" } as React.CSSProperties} onMouseMove={handleCardMove} onMouseLeave={handleCardLeave}>
                <span aria-hidden className="t30-card-glow" />
                <div className="t30-c-top">
                  <div className="t30-c-brand">TECH30</div>
                  <div className="t30-c-status">
                    <span className="t30-d" /> ACTIVE NODE
                  </div>
                </div>
                <div className="t30-c-div" />
                <div className="t30-c-id-row">
                  <div className="t30-sigil">
                    {sigilCells.map((on, i) => (
                      <i key={i} className={on ? "t30-on" : ""} />
                    ))}
                  </div>
                  <div className="t30-c-meta">
                    MEMBER CREDENTIAL<br />
                    CLEARANCE <b>LV.01</b><br />
                    SIGNAL <b>VERIFIED</b><br />
                    ISSUE <b>{loaded ? <Val>{dstr || "—"}</Val> : <Skel w="55px" h="9px" />}</b>
                  </div>
                </div>
                <div className="t30-c-name" style={{ minHeight: "50px" }}>{loaded ? <Val>{member.name ? member.name.toUpperCase() : "—"}</Val> : <Skel w="160px" h="46px" />}</div>
                <div className="t30-c-handle">{loaded ? <Val>{idData.handle || `${BRAND_HANDLE_PREFIX}—`}</Val> : <Skel w="140px" h="11px" />}</div>
                <div className="t30-c-div" />
                <div className="t30-c-fields">
                  <div className="t30-c-field"><span className="t30-k">BRANCH</span><span className="t30-v">{loaded ? <Val>{member.branch || "—"}</Val> : <Skel w="38px" h="13px" />}</span></div>
                  <div className="t30-c-field"><span className="t30-k">YEAR</span><span className="t30-v">{loaded ? <Val>{member.year || "—"}</Val> : <Skel w="28px" h="13px" />}</span></div>
                  <div className="t30-c-field"><span className="t30-k">ROLE</span><span className="t30-v">{loaded ? <Val>{member.role || "—"}</Val> : <Skel w="52px" h="13px" />}</span></div>
                </div>
                <div className="t30-c-div" />
                <div className="t30-c-fields">
                  <div className="t30-c-field"><span className="t30-k">MEMBER ID</span><span className="t30-v">{loaded ? <Val>{idData.memberId || "—"}</Val> : <Skel w="88px" h="13px" />}</span></div>
                  <div className="t30-c-field"><span className="t30-k">COHORT</span><span className="t30-v">{loaded ? <Val>{idData.cohort || "—"}</Val> : <Skel w="22px" h="13px" />}</span></div>
                </div>
                <div className="t30-c-barcode">
                  {barWidths.map((bar, i) => (
                    <i key={i} style={{ width: bar.w, opacity: bar.faint ? 0.35 : 0.8 }} />
                  ))}
                </div>
                <div className="t30-c-foot">
                  <span>{BRAND_DOMAIN.toUpperCase()}</span><span>DO NOT DUPLICATE</span>
                </div>
              </div>

              <div className="t30-reveal" style={{ "--d": "0.18s" } as React.CSSProperties}>
                <button className="t30-btn t30-primary profile-download" onClick={downloadCard} onMouseEnter={() => setDlScramKey((k) => k + 1)}>
                  <span>{scrambledDl}</span> <span className="t30-x">{dlLabel}</span>
                </button>
              </div>
            </div>

            {/* readout panel: saved values only, nothing editable */}
            <div className="profile-details t30-reveal" style={{ "--d": "0.18s" } as React.CSSProperties}>
              <dl className="profile-status">
                <div className="profile-tile"><dt>Status</dt><dd className="profile-status-value">{memberStatus ? memberStatus.toUpperCase() : "—"}</dd></div>
                <div className="profile-tile"><dt>Cohort</dt><dd>{loaded ? <Val>{idData.cohort || "—"}</Val> : <Skel w="40px" h="22px" />}</dd></div>
                <div className="profile-tile profile-member"><dt>Member ID</dt><dd>{loaded ? <Val>{idData.memberId || "—"}</Val> : <Skel w="150px" h="22px" />}</dd></div>
                <div className="profile-tile profile-handle">
                  <div>
                    <dt>Handle</dt>
                    <dd>{loaded ? <Val>{idData.handle || "—"}</Val> : <Skel w="200px" h="18px" />}</dd>
                  </div>
                  <dd className="profile-copy-cell">
                    <button type="button" className="profile-copy" onClick={copyHandle} aria-label="Copy handle">{copyLabel}</button>
                    <span className="profile-sr" aria-live="polite">{copyLabel === "COPIED" ? "COPIED" : ""}</span>
                  </dd>
                </div>
              </dl>

              <section className="profile-node">
                <div className="profile-node-head">
                  <h2 className="t30-ro-kick">{"// SUMMARY"}</h2>
                  <button type="button" className="t30-btn profile-btn profile-customize" ref={customizeRef} onClick={startEditing}>
                    <span>Customize</span>
                  </button>
                </div>
                <div className="profile-identity">
                  <SigilAvatar cells={sigilCells} />
                  <div>
                    <div className="profile-name">{savedForm.name || "—"}</div>
                    <div className={`profile-headline${savedForm.headline ? "" : " profile-muted"}`}>{savedForm.headline || "No headline yet"}</div>
                  </div>
                </div>
                {savedForm.bio ? (
                  <SummaryText key={savedForm.bio} text={savedForm.bio} />
                ) : (
                  <p className="profile-empty">Add a professional summary. Use Customize to write one.</p>
                )}
                <div className="profile-node-foot">
                  <div className="profile-tags">
                    {(["branch", "year", "role"] as const).map((key) => (
                      <span key={key}><span className="profile-label">{key.toUpperCase()}</span> {savedForm[key] || "—"}</span>
                    ))}
                  </div>
                  {safeResumeUrl(savedForm.resumeUrl) ? (
                    <ResumeLink url={savedForm.resumeUrl} />
                  ) : (
                    <span className="profile-no-resume">No resume linked</span>
                  )}
                </div>
                {saveState === "error" && !editing && (
                  <div className="profile-muted profile-err" role="alert">{saveError || "SAVE FAILED"}</div>
                )}
              </section>
            </div>
          </div>
        </div>
      </main>
      </div>

      {editing && (
        <EditDrawer
          form={form}
          onChange={setForm}
          dirty={dirty}
          saving={saving}
          error={saveState === "error" ? saveError || "Save failed" : ""}
          sigilCells={sigilCells}
          covered={editorOpen}
          onChangeSigil={() => setEditorOpen(true)}
          onSave={handleSave}
          onClose={discardChanges}
        />
      )}

      <canvas ref={canvasRef} width={760} height={1080} style={{ display: "none" }} />

      <SigilEditor
        isOpen={editorOpen}
        defaultSigil={hashSigilRef.current}
        onSave={(newSigil) => {
          const previous = sigilCells;
          setSigilCells(newSigil);
          // Saved values only: unsaved field edits stay unsaved.
          saveProfile({ ...savedForm, customSigil: newSigil }).then((saved) => {
            if (!saved) setSigilCells(previous);
          });
          setEditorOpen(false);
        }}
        onClose={() => setEditorOpen(false)}
      />

      {/* grain */}
      <div style={{
        position: "fixed", inset: "-50%", width: "200%", height: "200%",
        pointerEvents: "none", zIndex: 60, opacity: 0.035,
        backgroundImage: grainBg,
        animation: "grainShift 0.6s steps(2) infinite",
      }} />
    </>
  );
}
