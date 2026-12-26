// Procedural icon for Asteroids: a dark card holding a vector ship that
// SHOOTS a rock. The shot travels, the rock bursts, fragments fly, and the
// loop restarts — it has to read at 64px. Pure Node — super-sample →
// box-downsample → small palette. Deterministic so builds reproduce.
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 16, SHOT_N = 10;

const CARD_A = [12, 16, 28];
const CARD_B = [6, 8, 16];
const INK = [232, 240, 255];
const INK_D = [140, 168, 210];
const EXH = [255, 196, 96];
const ROCK = [186, 198, 214];
const GLOW = [96, 160, 255];
const SPARK = [255, 255, 255];

const SHIP = [-5, 4, 0, -12, 5, 4];
const EXHAUST = [-3, 6, 0, 11, 3, 6];
const ROCK_P = [-10, 0, -5, 7, -3, 4, 1, 10, 5, 4, 10, 0, 5, -6, 2, -10, -4, -10, -4, -5];

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD_A, CARD_B, INK, INK_D, EXH, ROCK, GLOW, SPARK]) {
    for (let s = 0; s <= 4; s++) pal.push(mix(b, [255, 255, 255], s * 0.1).map(Math.round));
    pal.push(mix(b, [0, 0, 0], 0.4).map(Math.round));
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

function xform(pts, rotDeg, scale, tx, ty) {
  const rad = rotDeg * Math.PI / 180;
  const s = Math.sin(rad), c = Math.cos(rad);
  const out = [];
  for (let i = 0; i < pts.length; i += 2) {
    const x = pts[i] * scale, y = pts[i + 1] * scale;
    out.push(c * x - s * y + tx, s * x + c * y + ty);
  }
  return out;
}
function distSeg(px, py, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-8) return Math.hypot(px - x0, py - y0);
  let t = ((px - x0) * dx + (py - y0) * dy) / l2;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  return Math.hypot(px - (x0 + t * dx), py - (y0 + t * dy));
}
function distPoly(px, py, pts, closed) {
  let best = 1e9;
  const n = pts.length / 2;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const j = (i + 1) % n;
    const d = distSeg(px, py, pts[i * 2], pts[i * 2 + 1], pts[j * 2], pts[j * 2 + 1]);
    if (d < best) best = d;
  }
  return best;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const shipRot = 38;
  const rockRot = -18 + f * -5;
  const thrust = (f % 3) !== 1;
  const shipX = 44, shipY = 90;
  const rockX = 90, rockY = 38;
  const ship = xform(SHIP, shipRot, 2.8, shipX, shipY);
  const exh = xform(EXHAUST, shipRot, 2.8, shipX, shipY);
  const hit = f >= SHOT_N;
  const k = hit ? (f - SHOT_N) / (FRAMES - SHOT_N) : 0;
  const rock = xform(ROCK_P, rockRot, hit ? 2.2 * (1 - k * 0.7) : 2.2, rockX, rockY);
  const bits = hit ? [
    xform(ROCK_P, rockRot + k * 50, 0.9, rockX + k * 18, rockY - k * 6),
    xform(ROCK_P, rockRot - k * 40, 0.8, rockX - k * 14, rockY - k * 16),
    xform(ROCK_P, rockRot + k * 70, 0.75, rockX + k * 4, rockY + k * 18),
  ] : [];
  const rad = (shipRot - 90) * Math.PI / 180;
  const ux = Math.cos(rad), uy = Math.sin(rad);
  const shotT = hit ? 1 : (f + 0.4) / SHOT_N;
  const shotX = shipX + ux * (12 + shotT * 48);
  const shotY = shipY + uy * (12 + shotT * 48);
  const boom = [];
  if (hit) {
    for (let i = 0; i < 5; i++) {
      const a = i * (Math.PI * 2 / 5) + 0.3;
      const L = 4 + k * 16;
      boom.push([rockX + Math.cos(a) * 2, rockY + Math.sin(a) * 2,
                 rockX + Math.cos(a) * L, rockY + Math.sin(a) * L]);
    }
  }

  for (let py = 0; py < RW; py++) {
    for (let px = 0; px < RW; px++) {
      const x = px / SS, y = py / SS;
      if (!inCard(x, y, 6, 20)) continue;
      let col = mix(CARD_A, CARD_B, Math.max(0, Math.min(1, (y - 6) / (OUT - 12))));
      const ds = distPoly(x, y, ship, true);
      const dr = (!hit || k < 0.75) ? distPoly(x, y, rock, true) : 99;
      const de = thrust ? distPoly(x, y, exh, false) : 99;
      let db = 99;
      for (let i = 0; i < bits.length; i++) {
        const d = distPoly(x, y, bits[i], true);
        if (d < db) db = d;
      }
      let dBoom = 99;
      for (let i = 0; i < boom.length; i++) {
        const b = boom[i];
        const d = distSeg(x, y, b[0], b[1], b[2], b[3]);
        if (d < dBoom) dBoom = d;
      }
      const dShot = hit ? 99 : distSeg(
        x, y,
        shotX - ux * 7, shotY - uy * 7,
        shotX + ux * 1.5, shotY + uy * 1.5
      );
      if (ds < 1.2) col = ds < 0.55 ? INK : mix(INK, GLOW, 0.35);
      else if (de < 1.05) col = de < 0.45 ? EXH : mix(EXH, CARD_A, 0.25);
      else if (dShot < 1.35) col = dShot < 0.7 ? SPARK : mix(SPARK, GLOW, 0.45);
      else if (dBoom < 1.05) col = dBoom < 0.5 ? SPARK : mix(EXH, SPARK, 0.4);
      else if (db < 1.1) col = db < 0.5 ? ROCK : mix(ROCK, INK_D, 0.4);
      else if (dr < 1.2) col = dr < 0.55 ? ROCK : mix(ROCK, INK_D, 0.4);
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

export function asteroidsIcon() {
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
    minCodeSize: 6, frames, delayCs: 10, transparentIndex: 0
  };
}

import { deflateSync } from 'node:zlib';

const GLYPHS = {
  A: [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  D: [0b11110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b11110],
  E: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  I: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b11111],
  O: [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  R: [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  S: [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  T: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  ' ': [0, 0, 0, 0, 0, 0, 0],
  0: [0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110],
  1: [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  2: [0b01110, 0b10001, 0b00001, 0b00110, 0b01000, 0b10000, 0b11111],
  4: [0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010],
  8: [0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110],
};
