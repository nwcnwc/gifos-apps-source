// Procedural Field Play icon: cyan particles on a transparent sticker, plus a
// 1200×720 mid-use cover of the field (no lettered tile).
import { deflateSync } from 'node:zlib';

const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;
const INK = [232, 238, 248];
const CYAN = [57, 208, 197];
const BLUE = [31, 111, 235];
const GOLD = [255, 210, 90];
const NAVY = [19, 41, 79];

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [NAVY, INK, CYAN, BLUE, GOLD, [11, 24, 50]]) {
    for (let s = 0; s <= 3; s++) pal.push(mix(b, [255, 255, 255], s * 0.12).map(Math.round));
    pal.push(mix(b, [0, 0, 0], 0.4).map(Math.round));
  }
  return pal.slice(0, 64);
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

function fieldAt(x, y) {
  // v = (cos y, cos x) — README 2
  return { vx: Math.cos(y), vy: Math.cos(x) };
}

function inDisk(x, y, cx, cy, r) {
  const dx = x - cx, dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const t = f / FRAMES;
  // faint vortex ring so the sticker reads at 64px — no opaque card
  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = px / SS, y = py / SS;
    const dx = x - 64, dy = y - 64;
    const r = Math.hypot(dx, dy);
    if (r > 58 || r < 10) continue;
    const ring = Math.exp(-Math.pow((r - 34) / 16, 2));
    const ang = Math.atan2(dy, dx) + t * Math.PI * 2;
    const col = mix(CYAN, GOLD, (Math.sin(ang * 3) * 0.5 + 0.5) * 0.4);
    const a = 0.18 + 0.35 * ring;
    const o = (py * RW + px) * 4;
    rgba[o] = col[0]; rgba[o + 1] = col[1]; rgba[o + 2] = col[2]; rgba[o + 3] = a;
  }
  for (let i = 0; i < 56; i++) {
    const seed = i * 17.13;
    let px = ((seed * 1.7) % 1) * 6 - 3;
    let py = ((seed * 2.3) % 1) * 6 - 3;
    for (let s = 0; s < f * 5 + 10; s++) {
      const v = fieldAt(px, py);
      px += v.vx * 0.07; py += v.vy * 0.07;
    }
    const cx = 64 + px * 14, cy = 64 + py * 14;
    if (!inDisk(cx, cy, 64, 64, 56)) continue;
    const sp = Math.min(1, Math.hypot(Math.cos(py), Math.cos(px)));
    const col = mix(CYAN, GOLD, sp);
    for (let sy = -2; sy <= 2; sy++) for (let sx = -2; sx <= 2; sx++) {
      const x = cx + sx, y = cy + sy;
      if (x < 0 || y < 0 || x >= OUT || y >= OUT) continue;
      if (!inDisk(x, y, 64, 64, 58)) continue;
      for (let qy = 0; qy < SS; qy++) for (let qx = 0; qx < SS; qx++) {
        const o = ((((y | 0) * SS + qy) * RW) + ((x | 0) * SS + qx)) * 4;
        rgba[o] = col[0]; rgba[o + 1] = col[1]; rgba[o + 2] = col[2]; rgba[o + 3] = 1;
      }
    }
  }
  const idx = new Uint8Array(OUT * OUT);
  for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
    let r = 0, g = 0, b = 0, a = 0, nn = SS * SS;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const o = (((y * SS + sy) * RW) + (x * SS + sx)) * 4;
      r += rgba[o]; g += rgba[o + 1]; b += rgba[o + 2]; a += rgba[o + 3];
    }
    if (a / nn < 0.22) { idx[y * OUT + x] = 0; continue; }
    idx[y * OUT + x] = nearest(pal, r / nn, g / nn, b / nn);
  }
  return idx;
}

export function fieldPlayIcon() {
  const pal = buildPalette();
  const frames = [];
  for (let f = 0; f < FRAMES; f++) frames.push(frameIndices(pal, f));
  const CT = 64;
  const flat = new Array(CT * 3).fill(0);
  for (let i = 0; i < pal.length && i < CT; i++) {
    flat[i * 3] = pal[i][0] | 0; flat[i * 3 + 1] = pal[i][1] | 0; flat[i * 3 + 2] = pal[i][2] | 0;
  }
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 6, frames, delayCs: 10, transparentIndex: 0 };
}
