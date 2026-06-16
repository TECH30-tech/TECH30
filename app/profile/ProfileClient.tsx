"use client";
import { useEffect, useRef, useState } from "react";
import { genIdentity } from "../lib/identity";
import { updateMemberSigil } from "../lib/auth";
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

function drawLine(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawCard(
  ctx: CanvasRenderingContext2D,
  M: Member & { memberId: string; handle: string; cohort: number },
  dstr: string,
  sigilCells: boolean[],
  barWidths: { w: number; faint: boolean }[]
) {
  const W = 760, H = 1080, P = 54;
  const fg = "#e9e7e0";
  const dim = "rgba(233,231,224,0.4)";
  const faint = "rgba(233,231,224,0.12)";

  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#0a0a0f";
  ctx.fillRect(0, 0, W, H);

  // grid
  ctx.strokeStyle = "rgba(233,231,224,0.035)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 48) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 0; y <= H; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

  // border
  ctx.strokeStyle = "rgba(233,231,224,0.18)";
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, W - 20, H - 20);

  // corner ticks
  ctx.strokeStyle = fg;
  ctx.lineWidth = 2;
  const tick = 26;
  ctx.beginPath(); ctx.moveTo(10, 10 + tick); ctx.lineTo(10, 10); ctx.lineTo(10 + tick, 10); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W - 10, H - 10 - tick); ctx.lineTo(W - 10, H - 10); ctx.lineTo(W - 10 - tick, H - 10); ctx.stroke();

  // header
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = fg;
  ctx.font = '700 30px "Space Mono", monospace';
  ctx.textAlign = "left";
  ctx.fillText("SOCIALIZZ", P, 84);
  ctx.font = '400 16px "Space Mono", monospace';
  ctx.fillStyle = dim;
  ctx.textAlign = "right";
  ctx.fillText("ACTIVE NODE", W - P, 80);
  ctx.fillStyle = "#c8553a";
  ctx.beginPath();
  ctx.arc(W - P - 138, 75, 6, 0, Math.PI * 2);
  ctx.fill();

  // divider
  ctx.strokeStyle = faint;
  ctx.lineWidth = 1;
  drawLine(ctx, P, 112, W - P, 112);

  // sigil
  const sx = P, sy = 148, ss = 170, cell = ss / 5;
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      ctx.fillStyle = sigilCells[r * 5 + c] ? "rgba(233,231,224,0.92)" : "rgba(233,231,224,0.06)";
      ctx.fillRect(sx + c * cell + 1, sy + r * cell + 1, cell - 3, cell - 3);
    }
  }

  // meta beside sigil
  ctx.textAlign = "left";
  const mx = sx + ss + 30;
  let my = 176;
  const metaLine = (label: string, val: string) => {
    ctx.font = '400 15px "Space Mono", monospace';
    ctx.fillStyle = dim;
    ctx.fillText(label, mx, my);
    ctx.fillStyle = "rgba(233,231,224,0.78)";
    ctx.fillText(val, mx, my + 24);
    my += 58;
  };
  metaLine("MEMBER CREDENTIAL", "CLEARANCE LV.01");
  metaLine("SIGNAL", "VERIFIED");
  metaLine("ISSUE", dstr);

  // name
  ctx.fillStyle = fg;
  let nameSize = 72;
  ctx.font = `${nameSize}px "Anton", sans-serif`;
  const nm = M.name.toUpperCase();
  while (ctx.measureText(nm).width > W - 2 * P && nameSize > 34) {
    nameSize -= 3;
    ctx.font = `${nameSize}px "Anton", sans-serif`;
  }
  ctx.fillText(nm, P, 458);

  // handle
  ctx.font = '400 22px "Space Mono", monospace';
  ctx.fillStyle = "#7fbdf0";
  ctx.fillText(M.handle, P, 498);

  // divider
  ctx.strokeStyle = faint;
  drawLine(ctx, P, 532, W - P, 532);

  // fields
  const fields: [string, string][] = [
    ["BRANCH", M.branch],
    ["YEAR", M.year],
    ["ROLE", M.role],
  ];
  let fy = 580;
  fields.forEach(([k, v]) => {
    ctx.textAlign = "left";
    ctx.font = '400 17px "Space Mono", monospace';
    ctx.fillStyle = dim;
    ctx.fillText(k, P, fy);
    ctx.textAlign = "right";
    ctx.font = '700 26px "Space Mono", monospace';
    ctx.fillStyle = fg;
    ctx.fillText(v, W - P, fy);
    fy += 54;
  });

  ctx.strokeStyle = faint;
  drawLine(ctx, P, fy - 14, W - P, fy - 14);

  // id + cohort
  const meta2: [string, string][] = [
    ["MEMBER ID", M.memberId],
    ["COHORT", String(M.cohort)],
  ];
  fy += 30;
  meta2.forEach(([k, v]) => {
    ctx.textAlign = "left";
    ctx.font = '400 17px "Space Mono", monospace';
    ctx.fillStyle = dim;
    ctx.fillText(k, P, fy);
    ctx.textAlign = "right";
    ctx.font = '700 24px "Space Mono", monospace';
    ctx.fillStyle = fg;
    ctx.fillText(v, W - P, fy);
    fy += 52;
  });

  // barcode
  const by = fy + 6, bh = 64;
  let bx = P;
  for (let i = 0; i < barWidths.length; i++) {
    const w = barWidths[i].w * 3.2;
    ctx.fillStyle = barWidths[i].faint ? "rgba(233,231,224,0.35)" : "rgba(233,231,224,0.8)";
    ctx.fillRect(bx, by, w, bh);
    bx += w + 4;
    if (bx > W - P) break;
  }

  // footer
  ctx.textAlign = "left";
  ctx.font = '400 14px "Space Mono", monospace';
  ctx.fillStyle = "rgba(233,231,224,0.35)";
  ctx.fillText("SOCIALIZZ.IN", P, H - 44);
  ctx.textAlign = "right";
  ctx.fillText("DO NOT DUPLICATE", W - P, H - 44);
}

export default function ProfileClient() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hashSigilRef = useRef<boolean[]>([]);
  const [member, setMember] = useState<Member>(SAMPLE);
  const [idData, setIdData] = useState({ memberId: "", handle: "", cohort: 0, hash: 0 });
  const [sigilCells, setSigilCells] = useState<boolean[]>([]);
  const [barWidths, setBarWidths] = useState<{ w: number; faint: boolean }[]>([]);
  const [dstr, setDstr] = useState("");
  const [copyLabel, setCopyLabel] = useState("⧉");
  const [dlLabel, setDlLabel] = useState("PNG ↓");
  const [editorOpen, setEditorOpen] = useState(false);

  useEffect(() => {
    let M: Member = SAMPLE;
    try {
      const stored = JSON.parse(localStorage.getItem("socializz_member") || "null");
      if (stored?.name) M = stored;
    } catch {}

    setMember(M);

    const idg = genIdentity(M.name, M.email);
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

    const issued = new Date(M.issued || Date.now());
    setDstr(issued.toISOString().slice(0, 10).replace(/-/g, "."));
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
      a.download = `socializz-${idData.memberId || "card"}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      setDlLabel("PNG ↓");
    }, "image/png");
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

      <main className="sz-wrap">
        {/* membership card */}
        <div className="sz-card sz-reveal" style={{ "--d": "0.05s" } as React.CSSProperties}>
          <div className="sz-c-top">
            <div className="sz-c-brand">SOCIALIZZ</div>
            <div className="sz-c-status">
              <span className="sz-d" /> ACTIVE NODE
            </div>
          </div>
          <div className="sz-c-div" />
          <div className="sz-c-id-row">
            <div className="sz-sigil">
              {sigilCells.map((on, i) => (
                <i key={i} className={on ? "sz-on" : ""} />
              ))}
            </div>
            <div className="sz-c-meta">
              MEMBER CREDENTIAL<br />
              CLEARANCE <b>LV.01</b><br />
              SIGNAL <b>VERIFIED</b><br />
              ISSUE <b>{dstr || "—"}</b>
            </div>
          </div>
          <div className="sz-c-name">{member.name ? member.name.toUpperCase() : "—"}</div>
          <div className="sz-c-handle">{idData.handle || "socializz.in/v/—"}</div>
          <div className="sz-c-div" />
          <div className="sz-c-fields">
            <div className="sz-c-field"><span className="sz-k">BRANCH</span><span className="sz-v">{member.branch || "—"}</span></div>
            <div className="sz-c-field"><span className="sz-k">YEAR</span><span className="sz-v">{member.year || "—"}</span></div>
            <div className="sz-c-field"><span className="sz-k">ROLE</span><span className="sz-v">{member.role || "—"}</span></div>
          </div>
          <div className="sz-c-div" />
          <div className="sz-c-fields">
            <div className="sz-c-field"><span className="sz-k">MEMBER ID</span><span className="sz-v">{idData.memberId || "—"}</span></div>
            <div className="sz-c-field"><span className="sz-k">COHORT</span><span className="sz-v">{idData.cohort || "—"}</span></div>
          </div>
          <div className="sz-c-barcode">
            {barWidths.map((bar, i) => (
              <i key={i} style={{ width: bar.w, opacity: bar.faint ? 0.35 : 0.8 }} />
            ))}
          </div>
          <div className="sz-c-foot">
            <span>SOCIALIZZ.IN</span><span>DO NOT DUPLICATE</span>
          </div>
        </div>

        {/* readout panel */}
        <div className="sz-readout sz-reveal" style={{ "--d": "0.18s" } as React.CSSProperties}>
          <div className="sz-ro-kick">// CREDENTIAL ISSUED</div>
          <div className="sz-ro-head">YOU&apos;RE<br />ON THE<br />SIGNAL</div>
          <div className="sz-ro-sub">
            Your node is live. The platform is still being built — most channels remain dark.
            Keep this credential; it&apos;s how the network will know you first.
          </div>
          <div className="sz-ro-list">
            <div className="sz-ro-row"><span className="sz-k">Status</span><span className="sz-v">ACTIVE</span></div>
            <div className="sz-ro-row"><span className="sz-k">Member ID</span><span className="sz-v">{idData.memberId || "—"}</span></div>
            <div className="sz-ro-row"><span className="sz-k">Handle</span><span className="sz-v sz-cool">{idData.handle || "—"}</span></div>
            <div className="sz-ro-row"><span className="sz-k">Cohort</span><span className="sz-v">{idData.cohort || "—"}</span></div>
          </div>
          <div className="sz-ro-actions">
            <button className="sz-btn sz-primary" onClick={downloadCard}>
              Download Credential <span className="sz-x">{dlLabel}</span>
            </button>
            <button className="sz-btn" onClick={copyHandle}>
              Copy Handle <span className="sz-x">{copyLabel}</span>
            </button>
            <button className="sz-btn" onClick={() => setEditorOpen(true)}>
              Customize Sigil <span className="sz-x">◈</span>
            </button>
            <a className="sz-btn" href="/">
              Return to Transmission <span className="sz-x">←</span>
            </a>
          </div>
          <div className="sz-ro-note">
            <span className="sz-lk">GLOBAL L. · HALL OF FAME · COMMUNITY · TECH30 · GAMES</span><br />
            — channels locked. unlocking in sequence.
          </div>
        </div>
      </main>

      <canvas ref={canvasRef} width={760} height={1080} style={{ display: "none" }} />

      <SigilEditor
        isOpen={editorOpen}
        defaultSigil={hashSigilRef.current}
        onSave={(newSigil) => {
          updateMemberSigil(newSigil);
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
