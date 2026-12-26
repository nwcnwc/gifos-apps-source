// Procedural icon for Squoosh: a round cyan blob that SQUASHES. The loop
// pinches it wide-and-flat then lets it bounce back round — that is the app
// in one glyph. Super-sample → box-downsample → small palette, same pipeline
// the other app icons use. Deterministic, so builds reproduce.
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;

const CARD_A = [18, 28, 40];
const CARD_B = [8, 12, 18];
const BLOB = [0, 149, 255];
const BLOB_HI = [180, 230, 255];
const BLOB_LO = [0, 70, 140];
const EYE = [8, 16, 28];

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

function inCard(x, y, m, r) {
  const lo = m, hi = OUT - m;
  if (x < lo || x > hi || y < lo || y > hi) return false;
  const cx = Math.min(Math.max(x, lo + r), hi - r), cy = Math.min(Math.max(y, lo + r), hi - r);
  if (x >= lo + r && x <= hi - r) return true;
  if (y >= lo + r && y <= hi - r) return true;
  const dx = x - cx, dy = y - cy; return dx * dx + dy * dy <= r * r;
}

function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD_A, CARD_B, BLOB, BLOB_HI, BLOB_LO, EYE]) {
    for (let s = 0; s <= 5; s++) pal.push(mix(b, [255, 255, 255], s * 0.1).map(Math.round));
    for (let s = 1; s <= 3; s++) pal.push(mix(b, [0, 0, 0], s * 0.2).map(Math.round));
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

function squash(f) {
  const u = f / FRAMES;
  return 0.5 - 0.5 * Math.cos(2 * Math.PI * u); // 0 round → 1 flat → 0
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const m = 8, rad = 22;
  const sq = squash(f);
  const rx = 28 + 16 * sq, ry = 28 - 12 * sq;
  const cx = 64, cy = 66 + 4 * sq;
  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = px / SS, y = py / SS;
    let col = null, a = 0;
    if (inCard(x, y, m, rad)) {
      a = 1;
      col = mix(CARD_A, CARD_B, Math.max(0, Math.min(1, (y - m) / (OUT - 2 * m))));
      const nx = (x - cx) / rx, ny = (y - cy) / ry;
      const d2 = nx * nx + ny * ny;
      if (d2 <= 1) {
        const d = Math.sqrt(d2);
        const hx = nx * 0.45 - 0.35, hy = ny * 0.45 - 0.4;
        const hi = Math.max(0, 1 - Math.hypot(hx, hy) / 0.85);
        col = mix(mix(BLOB_LO, BLOB, 0.55 + 0.45 * (1 - d)), BLOB_HI, hi * hi * 0.85);
        // two eyes, stretched with the blob so they stay "on" it
        const ex = 0.32, ey = -0.12, er = 0.13 - 0.03 * sq;
        const e1 = Math.hypot(nx + ex, (ny - ey) * (ry / rx)) ;
        const e2 = Math.hypot(nx - ex, (ny - ey) * (ry / rx));
        if (e1 < er || e2 < er) col = EYE;
        else if (e1 < er + 0.06 || e2 < er + 0.06) col = mix(col, EYE, 0.4);
      }
    }
    const o = (py * RW + px) * 4;
    if (a) { rgba[o] = col[0]; rgba[o + 1] = col[1]; rgba[o + 2] = col[2]; rgba[o + 3] = 1; }
  }
  const idx = new Uint8Array(OUT * OUT);
  for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
    let r = 0, g = 0, b = 0, a = 0; const n = SS * SS;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const o = (((y * SS + sy) * RW) + (x * SS + sx)) * 4;
      r += rgba[o]; g += rgba[o + 1]; b += rgba[o + 2]; a += rgba[o + 3];
    }
    if (a / n < 0.5) { idx[y * OUT + x] = 0; continue; }
    idx[y * OUT + x] = nearest(pal, r / n, g / n, b / n);
  }
  return idx;
}

export function squooshIcon() {
  const pal = buildPalette();
  const frames = [];
  for (let f = 0; f < FRAMES; f++) frames.push(frameIndices(pal, f));
  const CT = 64;
  const flat = new Array(CT * 3).fill(0);
  for (let i = 0; i < pal.length && i < CT; i++) {
    flat[i * 3] = pal[i][0] | 0; flat[i * 3 + 1] = pal[i][1] | 0; flat[i * 3 + 2] = pal[i][2] | 0;
  }
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 6, frames, delayCs: 7, transparentIndex: 0 };
}

// A store-cover screenshot of the UI, painted as RGBA and written as PNG.
// No canvas, no sharp: zlib is built into Node. Deterministic.
import { deflateSync } from 'node:zlib';
