import { deflateSync } from 'node:zlib';
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;
const CARD = [22, 18, 32];
const INK = [16, 12, 24];
const Q = [20, 16, 20];
const XCOL = [40, 28, 36];
const COLS = [
  [94, 79, 162], [50, 135, 189], [213, 62, 79], [172, 221, 165],
  [253, 174, 97], [101, 194, 165], [245, 109, 67], [108, 122, 137],
];
function mix(a, b, t) { return [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t]; }
function inCard(x, y, m, r) {
  const lo = m, hi = OUT - m;
  if (x < lo || x > hi || y < lo || y > hi) return false;
  const cx = Math.min(Math.max(x, lo + r), hi - r), cy = Math.min(Math.max(y, lo + r), hi - r);
  if (x >= lo + r && x <= hi - r) return true;
  if (y >= lo + r && y <= hi - r) return true;
  const dx = x - cx, dy = y - cy; return dx * dx + dy * dy <= r * r;
}
function buildPalette() {
  const pal = [[0,0,0], CARD, INK, Q, XCOL, [255,255,255], [244,238,248]];
  for (const b of COLS) { pal.push(b); pal.push(mix(b,[255,255,255],0.25).map(Math.round)); pal.push(mix(b,[0,0,0],0.3).map(Math.round)); }
  return pal.slice(0, 64);
}
function nearest(pal, r, g, b) {
  let bi = 1, bd = 1e9;
  for (let i = 1; i < pal.length; i++) {
    const p = pal[i], d = (p[0]-r)**2 + (p[1]-g)**2 + (p[2]-b)**2;
    if (d < bd) { bd = d; bi = i; }
  }
  return bi;
}
const REG = [
  'AAAABBCC','AAAABBCC','AADDBBCC','AADDEECC','FFDDEECC','FFGGEEHH','FFGGEEHH','FFGGHHHH'
];
// A crown that reads at 64px Home Screen size: 5×5 in cell space.
function crown(lx, ly) {
  // lx,ly in 0..1 of the cell. Points of a queen.
  const cx = 0.5, cy = 0.52;
  const dx = lx - cx, dy = ly - cy;
  if (ly > 0.78 && ly < 0.90 && lx > 0.22 && lx < 0.78) return true; // base
  if (ly > 0.58 && ly < 0.80 && lx > 0.28 && lx < 0.72) return true; // band
  // three spikes
  const spikes = [0.30, 0.50, 0.70];
  for (const sx of spikes) {
    const px = lx - sx, py = ly - 0.34;
    if (px * px * 18 + py * py * 9 < 0.22 && ly < 0.62) return true;
  }
  if (dx * dx + dy * dy < 0.012) return true;
  return false;
}
function xMark(lx, ly) {
  const a = Math.abs(lx - ly);
  const b = Math.abs(lx - (1 - ly));
  return (a < 0.12 || b < 0.12) && lx > 0.18 && lx < 0.82 && ly > 0.18 && ly < 0.82;
}
function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const placed = Math.min(8, Math.floor((f / (FRAMES - 1)) * 8) + 1);
  const queens = [[0,3],[1,6],[2,1],[3,7],[4,4],[5,0],[6,5],[7,2]];
  const xs = [[0,0],[0,1],[1,0],[2,0],[3,1],[4,1],[5,2],[6,1],[7,0],[7,7]];
  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = px / SS, y = py / SS;
    if (!inCard(x, y, 6, 14)) continue;
    const col0 = 18, row0 = 18, s = 11.5;
    const c = Math.floor((x - col0) / s), r = Math.floor((y - row0) / s);
    let col = CARD;
    if (c >= 0 && c < 8 && r >= 0 && r < 8) {
      const letter = REG[r].charCodeAt(c) - 65;
      col = COLS[letter] || CARD;
      const lx = (x - col0) / s - c, ly = (y - row0) / s - r;
      let isQ = false;
      for (let i = 0; i < placed; i++) {
        if (queens[i][0] === r && queens[i][1] === c) isQ = true;
      }
      if (isQ && crown(lx, ly)) col = Q;
      else if (!isQ) {
        for (const p of xs) {
          if (p[0] === r && p[1] === c && xMark(lx, ly)) col = mix(col, XCOL, 0.55);
        }
      }
    }
    const o = (py * RW + px) * 4;
    rgba[o] = col[0]; rgba[o+1] = col[1]; rgba[o+2] = col[2]; rgba[o+3] = 1;
  }
  const idx = new Uint8Array(OUT * OUT);
  for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
    let r = 0, g = 0, b = 0, a = 0, n = SS * SS;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const o = (((y * SS + sy) * RW) + (x * SS + sx)) * 4;
      r += rgba[o]; g += rgba[o+1]; b += rgba[o+2]; a += rgba[o+3];
    }
    idx[y * OUT + x] = a / n < 0.5 ? 0 : nearest(pal, r / n, g / n, b / n);
  }
  return idx;
}
export function queensIcon() {
  const pal = buildPalette(), frames = [];
  for (let f = 0; f < FRAMES; f++) frames.push(frameIndices(pal, f));
  const CT = 64, flat = new Array(CT * 3).fill(0);
  for (let i = 0; i < pal.length && i < CT; i++) {
    flat[i*3] = pal[i][0]|0; flat[i*3+1] = pal[i][1]|0; flat[i*3+2] = pal[i][2]|0;
  }
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 6, frames, delayCs: 10, transparentIndex: 0 };
}
function fill(put, x0, y0, x1, y1, r, g, b) {
  x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0);
  x1 = Math.min(1200, x1 | 0); y1 = Math.min(720, y1 | 0);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) put(x, y, r, g, b);
}
