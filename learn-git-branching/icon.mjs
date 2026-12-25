// Sticker icon: a tiny commit graph that grows a branch and merges.
// Readable at 64px. Transparent outside a rounded card.
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 8;

const CARD_A = [27, 40, 50];
const CARD_B = [18, 28, 36];
const INK = [232, 240, 248];
const MAIN = [61, 159, 216];
const SIDE = [232, 140, 72];
const MERGE = [125, 206, 154];
const LABEL = [246, 211, 107];

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD_A, CARD_B, INK, MAIN, SIDE, MERGE, LABEL]) {
    for (let s = 0; s <= 3; s++) pal.push(mix(b, [255, 255, 255], s * 0.12).map(Math.round));
    pal.push(mix(b, [0, 0, 0], 0.35).map(Math.round));
  }
  return pal;
}
function nearest(pal, r, g, b) {
  let bi = 1, bd = 1e9;
  for (let i = 1; i < pal.length; i++) {
    const p = pal[i], dr = p[0] - r, dg = p[1] - g, db = p[2] - b;
    const d = dr * dr + dg * dg + db * db;
    if (d < bd) { bd = d; bi = i; }
  }
  return bi;
}
function inCard(x, y, m, r) {
  const lo = m, hi = OUT - m;
  if (x < lo || x > hi || y < lo || y > hi) return false;
  const cx = Math.min(Math.max(x, lo + r), hi - r);
  const cy = Math.min(Math.max(y, lo + r), hi - r);
  if (x >= lo + r && x <= hi - r) return true;
  if (y >= lo + r && y <= hi - r) return true;
  const dx = x - cx, dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}
function distSeg(px, py, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-8) return Math.hypot(px - x0, py - y0);
  let t = ((px - x0) * dx + (py - y0) * dy) / l2;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  return Math.hypot(px - (x0 + t * dx), py - (y0 + t * dy));
}
function distCircle(px, py, cx, cy) { return Math.hypot(px - cx, py - cy); }

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const showC1 = f >= 1;
  const showSide = f >= 3;
  const showC2 = f >= 4;
  const showMerge = f >= 6;
  const C0 = [44, 92], C1 = [44, 58], C2 = [84, 58], C3 = [44, 26];

  for (let py = 0; py < RW; py++) {
    for (let px = 0; px < RW; px++) {
      const x = px / SS, y = py / SS;
      if (!inCard(x, y, 6, 22)) continue;
      let col = mix(CARD_A, CARD_B, Math.max(0, Math.min(1, (y - 6) / (OUT - 12))));
      const edges = [];
      if (showC1) edges.push([C0[0], C0[1], C1[0], C1[1], MAIN]);
      if (showC2) edges.push([C1[0], C1[1], C2[0], C2[1], SIDE]);
      if (showMerge) {
        edges.push([C1[0], C1[1], C3[0], C3[1], MAIN]);
        edges.push([C2[0], C2[1], C3[0], C3[1], MERGE]);
      }
      for (const e of edges) {
        const d = distSeg(x, y, e[0], e[1], e[2], e[3]);
        if (d < 1.4) col = d < 0.6 ? e[4] : mix(e[4], CARD_A, 0.25);
      }
      const nodes = [
        [C0, MAIN, true],
        [C1, MAIN, showC1],
        [C2, SIDE, showC2],
        [C3, MERGE, showMerge],
      ];
      for (const [p, c, on] of nodes) {
        if (!on) continue;
        const d = distCircle(x, y, p[0], p[1]);
        if (d < 11) col = d < 9.2 ? c : INK;
      }
      if (showSide) {
        const lx = 92, ly = 92;
        if (x > lx && x < lx + 22 && y > ly && y < ly + 12) col = LABEL;
      }
      const o = (py * RW + px) * 4;
      rgba[o] = col[0]; rgba[o + 1] = col[1]; rgba[o + 2] = col[2]; rgba[o + 3] = 1;
    }
  }
  const idx = new Uint8Array(OUT * OUT);
  for (let y = 0; y < OUT; y++) {
    for (let x = 0; x < OUT; x++) {
      let r = 0, g = 0, b = 0, a = 0, n = SS * SS;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const o = (((y * SS + sy) * RW) + (x * SS + sx)) * 4;
          r += rgba[o]; g += rgba[o + 1]; b += rgba[o + 2]; a += rgba[o + 3];
        }
      }
      if (a / n < 0.5) { idx[y * OUT + x] = 0; continue; }
      idx[y * OUT + x] = nearest(pal, r / n, g / n, b / n);
    }
  }
  return idx;
}

export function gitIcon() {
  const pal = buildPalette();
  const frames = [];
  for (let f = 0; f < FRAMES; f++) frames.push(frameIndices(pal, f));
  const CT = 64;
  const flat = new Array(CT * 3).fill(0);
  for (let i = 0; i < pal.length && i < CT; i++) {
    flat[i * 3] = pal[i][0] | 0;
    flat[i * 3 + 1] = pal[i][1] | 0;
    flat[i * 3 + 2] = pal[i][2] | 0;
  }
  return {
    width: OUT, height: OUT, palette: flat, numColors: CT,
    minCodeSize: 6, frames, delayCs: 14, transparentIndex: 0
  };
}

import { deflateSync } from 'node:zlib';
