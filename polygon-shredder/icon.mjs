// Procedural Polygon Shredder icon: coloured flakes bursting on a transparent
// sticker, plus a 1200×720 mid-use cover (no lettered tile).
import { deflateSync } from 'node:zlib';

const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;
const CORAL = [237, 106, 90];
const TEAL = [112, 193, 179];
const GOLD = [255, 224, 102];
const MINT = [199, 239, 207];
const CREAM = [244, 241, 187];
const COLS = [CORAL, TEAL, GOLD, MINT, [155, 193, 188], [240, 182, 127], CREAM];

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CORAL, TEAL, GOLD, MINT, CREAM, [32, 32, 32]]) {
    for (let s = 0; s <= 3; s++) pal.push(mix(b, [255, 255, 255], s * 0.12).map(Math.round));
    pal.push(mix(b, [0, 0, 0], 0.35).map(Math.round));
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
function inDisk(x, y, cx, cy, r) {
  const dx = x - cx, dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}
function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const t = f / FRAMES;
  // faint core cube so it reads at 64px
  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = px / SS, y = py / SS;
    const dx = Math.abs(x - 64), dy = Math.abs(y - 64);
    if (dx < 8 && dy < 8) {
      const o = (py * RW + px) * 4;
      const col = mix(CORAL, GOLD, t);
      rgba[o] = col[0]; rgba[o + 1] = col[1]; rgba[o + 2] = col[2]; rgba[o + 3] = 1;
    }
  }
  for (let i = 0; i < 80; i++) {
    const ang = i * 2.399 + t * 2.2;
    const dist = 6 + (i % 18) * 2.4 + Math.sin(t * 6.28 + i) * 6;
    const cx = 64 + Math.cos(ang) * dist;
    const cy = 64 + Math.sin(ang * 1.08) * dist * 0.88;
    if (!inDisk(cx, cy, 64, 64, 58)) continue;
    const col = COLS[i % COLS.length];
    const s = 1 + (i % 3);
    for (let sy = -s; sy <= s; sy++) for (let sx = -s; sx <= s; sx++) {
      const x = cx + sx, y = cy + sy;
      if (x < 0 || y < 0 || x >= OUT || y >= OUT) continue;
      if (!inDisk(x, y, 64, 64, 60)) continue;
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
export function polygonShredderIcon() {
  const pal = buildPalette();
  const frames = [];
  for (let f = 0; f < FRAMES; f++) frames.push(frameIndices(pal, f));
  const CT = 64, flat = new Array(CT * 3).fill(0);
  for (let i = 0; i < pal.length && i < CT; i++) {
    flat[i * 3] = pal[i][0] | 0; flat[i * 3 + 1] = pal[i][1] | 0; flat[i * 3 + 2] = pal[i][2] | 0;
  }
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 6, frames, delayCs: 10, transparentIndex: 0 };
}
