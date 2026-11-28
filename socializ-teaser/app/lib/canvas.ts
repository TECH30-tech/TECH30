import { BRAND_DOMAIN } from "./constants";

export type CardMember = {
  name: string;
  email: string;
  branch: string;
  year: string;
  role: string;
  issued: number;
  memberId: string;
  handle: string;
  cohort: number;
};

export const CARD_COLORS = {
  fg: "#e9e7e0",
  dim: "rgba(233,231,224,0.4)",
  faint: "rgba(233,231,224,0.12)",
};

function drawLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number
) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

export function drawCard(
  ctx: CanvasRenderingContext2D,
  M: CardMember,
  dstr: string,
  sigilCells: boolean[],
  barWidths: { w: number; faint: boolean }[]
) {
  const W = 760, H = 1080, P = 54;
  const { fg, dim, faint } = CARD_COLORS;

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
  ctx.fillText("TECH30", P, 84);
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
  ctx.fillText(BRAND_DOMAIN.toUpperCase(), P, H - 44);
  ctx.textAlign = "right";
  ctx.fillText("DO NOT DUPLICATE", W - P, H - 44);
}
