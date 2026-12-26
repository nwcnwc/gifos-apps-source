// Procedural icon: X and O take turns, then a win line draws across the top.
// Pure Node, super-sample → box-downsample. Deterministic.
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 16;

const CARD = [48, 50, 54];
const PAPER = [243, 230, 200];
const PAPER_D = [226, 210, 176];
const GRID = [58, 52, 40];
const INK = [26, 22, 18];
const OINK = [155, 48, 68];
const WIN = [196, 60, 60];

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD, PAPER, PAPER_D, GRID, INK, OINK, WIN]) {
    for (let s = 0; s <= 4; s++) pal.push(mix(b, [255, 255, 255], s * 0.1).map(Math.round));
    pal.push(mix(b, [0, 0, 0], 0.35).map(Math.round));
  }
  return pal;
}
function nearest(pal, r, g, b) {
  let bi = 1, bd = 1e9;
  for (let i = 1; i < pal.length; i++) {
    const p = pal[i], dr = p[0] - r, dg = p[1] - g, db = p[2] - b, d = dr * dr + dg * dg + db * db;
    if (d < bd) { bd = d; bi = i; }
  }
  return bi;
}
function inCard(x, y, m, r) {
  const lo = m, hi = OUT - m;
  if (x < lo || x > hi || y < lo || y > hi) return false;
  const cx = Math.min(Math.max(x, lo + r), hi - r), cy = Math.min(Math.max(y, lo + r), hi - r);
  if (x >= lo + r && x <= hi - r) return true;
  if (y >= lo + r && y <= hi - r) return true;
  const dx = x - cx, dy = y - cy; return dx * dx + dy * dy <= r * r;
}
function distToSeg(x, y, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
  if (l2 < 1e-6) return Math.hypot(x - x1, y - y1);
  let t = ((x - x1) * dx + (y - y1) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
}

function cellAt(r, c, boardIn, step) {
  return { cx: boardIn + (c + 0.5) * step, cy: boardIn + (r + 0.5) * step };
}

function drawX(col, x, y, cx, cy, s, w, ink) {
  if (distToSeg(x, y, cx - s, cy - s, cx + s, cy + s) < w) return ink;
  if (distToSeg(x, y, cx + s, cy - s, cx - s, cy + s) < w) return ink;
  return col;
}
function drawO(col, x, y, cx, cy, ro, ri, ink) {
  const d = Math.hypot(x - cx, y - cy);
  if (d <= ro && d >= ri) return ink;
  return col;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const m = 8, rad = 18, boardIn = 20;
  const n = 3, span = OUT - 2 * boardIn, step = span / n;
  // Five placements then a win line. Newest mark drops in.
  // X(0,0) O(1,1) X(0,2) O(2,1) X(0,1) — top row wins.
  const seq = [
    { r: 0, c: 0, x: true },
    { r: 1, c: 1, x: false },
    { r: 0, c: 2, x: true },
    { r: 2, c: 1, x: false },
    { r: 0, c: 1, x: true }
  ];
  const per = 2;
  const placeN = Math.min(seq.length, Math.floor(f / per) + 1);
  const sub = (f % per) / per;
  const drop = placeN <= seq.length && f < seq.length * per ? Math.max(0, 1 - sub) : 0;
  const winU = f >= 12 ? Math.min(1, (f - 12) / 3) : 0;

  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = px / SS, y = py / SS;
    let col = null, a = 0;
    if (inCard(x, y, m, rad)) {
      a = 1;
      const inside = x >= boardIn - 2 && x <= OUT - boardIn + 2 && y >= boardIn - 2 && y <= OUT - boardIn + 2;
      if (inside) {
        col = mix(PAPER, PAPER_D, Math.max(0, Math.min(1, (x + y) / (OUT * 2))));
        for (let i = 1; i < n; i++) {
          const p = boardIn + i * step;
          if (Math.abs(y - p) < 1.2 && x >= boardIn && x <= OUT - boardIn) col = GRID;
          if (Math.abs(x - p) < 1.2 && y >= boardIn && y <= OUT - boardIn) col = GRID;
        }
        const s = 9.2, w = 1.85;
        for (let k = 0; k < placeN; k++) {
          const mk = seq[k];
          const c = cellAt(mk.r, mk.c, boardIn, step);
          let cy = c.cy;
          if (k === placeN - 1 && drop) cy -= drop * 11;
          if (mk.x) col = drawX(col, x, y, c.cx, cy, s, w, INK);
          else col = drawO(col, x, y, c.cx, cy, 11.2, 7.8, OINK);
        }
        if (winU > 0) {
          const aC = cellAt(0, 0, boardIn, step);
          const bC = cellAt(0, 2, boardIn, step);
          const x2 = aC.cx + (bC.cx - aC.cx) * winU;
          if (distToSeg(x, y, aC.cx, aC.cy, x2, bC.cy) < 2.15) col = WIN;
        }
      } else col = CARD.slice();
    }
    const off = (py * RW + px) * 4;
    if (a) { rgba[off] = col[0]; rgba[off + 1] = col[1]; rgba[off + 2] = col[2]; rgba[off + 3] = 1; }
  }
  const idx = new Uint8Array(OUT * OUT);
  for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
    let r = 0, g = 0, b = 0, a = 0, nss = SS * SS;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const o = (((y * SS + sy) * RW) + (x * SS + sx)) * 4;
      r += rgba[o]; g += rgba[o + 1]; b += rgba[o + 2]; a += rgba[o + 3];
    }
    if (a / nss < 0.5) { idx[y * OUT + x] = 0; continue; }
    idx[y * OUT + x] = nearest(pal, r / nss, g / nss, b / nss);
  }
  return idx;
}

export function ticTacToeIcon() {
  const pal = buildPalette();
  const frames = [];
  for (let f = 0; f < FRAMES; f++) frames.push(frameIndices(pal, f));
  const CT = 64;
  const flat = new Array(CT * 3).fill(0);
  for (let i = 0; i < pal.length && i < CT; i++) {
    flat[i * 3] = pal[i][0] | 0; flat[i * 3 + 1] = pal[i][1] | 0; flat[i * 3 + 2] = pal[i][2] | 0;
  }
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 6, frames, delayCs: 8, transparentIndex: 0 };
}

import { deflateSync } from 'node:zlib';
