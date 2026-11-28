"use client";
import { useEffect, useRef, useState } from "react";
import { useScramble } from "../hooks/useScramble";
import { genIdentity } from "../lib/identity";
import { formatIssuedDate } from "../lib/utils";
import { drawCard } from "../lib/canvas";
import { BRAND_DOMAIN, BRAND_HANDLE_PREFIX } from "../lib/constants";
import { Navbar } from "../components/Navbar";
import { SigilEditor } from "./SigilEditor";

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

function Skel({ w, h }: { w: string; h: string }) {
  return <span className="t30-skel" style={{ width: w, height: h }} />;
}

function Val({ children }: { children: React.ReactNode }) {
  return <span style={{ animation: "t30-fadein 0.3s ease forwards" }}>{children}</span>;
}

export default function ProfileClient() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const hashSigilRef = useRef<boolean[]>([]);
  const [member, setMember] = useState<Member>(SAMPLE);
  const [idData, setIdData] = useState({ memberId: "", handle: "", cohort: 0, hash: 0 });
  const [sigilCells, setSigilCells] = useState<boolean[]>([]);
  const [barWidths, setBarWidths] = useState<{ w: number; faint: boolean }[]>([]);
  const [dstr, setDstr] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [copyLabel, setCopyLabel] = useState("⧉");
  const [dlLabel, setDlLabel] = useState("PNG ↓");
  const [dlScramKey, setDlScramKey] = useState(0);
  const [copyScramKey, setCopyScramKey] = useState(0);
  const [sigilScramKey, setSigilScramKey] = useState(0);
  const [returnScramKey, setReturnScramKey] = useState(0);
  const [editorOpen, setEditorOpen] = useState(false);
  const scrambledDl = useScramble("Download Credential", dlScramKey, 280);
  const scrambledCopy = useScramble("Copy Handle", copyScramKey, 260);
  const scrambledSigil = useScramble("Customize Sigil", sigilScramKey, 260);
  const scrambledReturn = useScramble("Return to Transmission", returnScramKey, 300);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/profile");
        const json = await res.json().catch(() => ({}));
        const profile = json?.data?.profile;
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
          avatarUrl: profile.avatar_url,
        };
        setMember(M);

        const idg = genIdentity(M.name || profile.email, M.email);
        const memberId = M.memberId || idg.memberId;
        const handle = M.handle || idg.handle;
        const cohort = M.cohort || idg.cohort;
        const H = idg.hash;

        setIdData({ memberId, handle, cohort, hash: H });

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
      {/* grid */}
      <div style={{
        position: "fixed", inset: 0, pointerEvents: "none", zIndex: 0,
        backgroundImage: "linear-gradient(to right, rgba(233,231,224,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(233,231,224,0.03) 1px, transparent 1px)",
        backgroundSize: "64px 64px",
      }} />

      {/* bottom corners only */}
      {(["bl", "br"] as const).map((pos) => (
        <div key={pos} style={{
          position: "fixed", width: 20, height: 20, zIndex: 40, opacity: 0.25, pointerEvents: "none",
          ...(pos === "bl" ? { bottom: 22, left: 22 } : { bottom: 22, right: 22 }),
        }}>
          <span style={{ position: "absolute", background: "#e9e7e0", width: 20, height: 1, bottom: 0, ...(pos === "bl" ? { left: 0 } : { right: 0 }) }} />
          <span style={{ position: "absolute", background: "#e9e7e0", width: 1, height: 20, bottom: 0, ...(pos === "bl" ? { left: 0 } : { right: 0 }) }} />
        </div>
      ))}

      <Navbar />

      <main className="t30-wrap">
        {/* membership card */}
        <div className="t30-card t30-reveal" ref={cardRef} style={{ "--d": "0.05s" } as React.CSSProperties} onMouseMove={handleCardMove} onMouseLeave={handleCardLeave}>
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

        {/* readout panel */}
        <div className="t30-readout t30-reveal" style={{ "--d": "0.18s" } as React.CSSProperties}>
          <div className="t30-ro-kick">// CREDENTIAL ISSUED</div>
          <div className="t30-ro-head">YOU&apos;RE<br />ON THE<br />SIGNAL</div>
          <div className="t30-ro-sub">
            Your node is live. The platform is still being built — most channels remain dark.
            Keep this credential; it&apos;s how the network will know you first.
          </div>
          <div className="t30-ro-list">
            <div className="t30-ro-row"><span className="t30-k">Status</span><span className="t30-v">ACTIVE</span></div>
            <div className="t30-ro-row"><span className="t30-k">Member ID</span><span className="t30-v">{loaded ? <Val>{idData.memberId || "—"}</Val> : <Skel w="90px" h="13px" />}</span></div>
            <div className="t30-ro-row"><span className="t30-k">Handle</span><span className="t30-v t30-cool">{loaded ? <Val>{idData.handle || "—"}</Val> : <Skel w="120px" h="13px" />}</span></div>
            <div className="t30-ro-row"><span className="t30-k">Cohort</span><span className="t30-v">{loaded ? <Val>{idData.cohort || "—"}</Val> : <Skel w="26px" h="13px" />}</span></div>
          </div>
          <div className="t30-ro-actions">
            <button className="t30-btn t30-primary" onClick={downloadCard} onMouseEnter={() => setDlScramKey((k) => k + 1)}>
              <span>{scrambledDl}</span> <span className="t30-x">{dlLabel}</span>
            </button>
            <button className="t30-btn" onClick={copyHandle} onMouseEnter={() => setCopyScramKey((k) => k + 1)}>
              <span>{scrambledCopy}</span> <span className="t30-x">{copyLabel}</span>
            </button>
            <button className="t30-btn" onClick={() => setEditorOpen(true)} onMouseEnter={() => setSigilScramKey((k) => k + 1)}>
              <span>{scrambledSigil}</span> <span className="t30-x">◈</span>
            </button>
            <a className="t30-btn" href="/" onMouseEnter={() => setReturnScramKey((k) => k + 1)}>
              <span>{scrambledReturn}</span> <span className="t30-x">←</span>
            </a>
          </div>
          <div className="t30-ro-note">
            <span className="t30-lk">GLOBAL L. · HALL OF FAME · COMMUNITY · TECH30 · GAMES</span><br />
            — channels locked. unlocking in sequence.
          </div>
        </div>
      </main>

      <canvas ref={canvasRef} width={760} height={1080} style={{ display: "none" }} />

      <SigilEditor
        isOpen={editorOpen}
        defaultSigil={hashSigilRef.current}
        onSave={(newSigil) => {
          // shortcut: sigil is held in component state only until Phase 5 persists it.
          setSigilCells(newSigil);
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
