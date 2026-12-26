// Procedural icon for JS Paint: a teal Win98-ish card holding a white canvas
// with a paintbrush that dabs a colour across the frames. Same super-sample →
// box-downsample → small-palette pipeline as the other app icons.
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;

const CARD = [0, 104, 104];
const CARD_D = [0, 72, 72];
const TEAL = [0, 128, 128];
const PAPER = [248, 248, 240];
const INK = [16, 16, 24];
const RED = [200, 48, 48];
const BLUE = [40, 80, 180];
const YEL = [232, 188, 48];
const WOOD = [150, 92, 44];

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD, CARD_D, TEAL, PAPER, INK, RED, BLUE, YEL, WOOD]) {
    for (let s = 0; s <= 4; s++) pal.push(mix(b, [255, 255, 255], s * 0.12).map(Math.round));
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
function inRoundRect(x, y, x0, y0, w, h, r) {
  if (x < x0 || y < y0 || x > x0 + w || y > y0 + h) return false;
  const cx = Math.min(Math.max(x, x0 + r), x0 + w - r);
  const cy = Math.min(Math.max(y, y0 + r), y0 + h - r);
  if (x >= x0 + r && x <= x0 + w - r) return true;
  if (y >= y0 + r && y <= y0 + h - r) return true;
  const dx = x - cx, dy = y - cy; return dx * dx + dy * dy <= r * r;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const t = f / FRAMES;
  const dab = 0.5 - 0.5 * Math.cos(t * Math.PI * 2);
  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = (px + 0.5) / SS, y = (py + 0.5) / SS;
    const o = (py * RW + px) * 4;
    if (!inCard(x, y, 6, 18)) continue;
    let col = mix(CARD, CARD_D, (y / OUT) * 0.55);
    // inset paper
    if (inRoundRect(x, y, 22, 24, 84, 72, 4)) {
      col = PAPER;
      // a little house
      if (y > 58 && y < 84 && x > 38 && x < 62) col = mix(WOOD, PAPER, 0.15);
      if (y > 46 && y < 62 && Math.abs(x - 50) < (62 - y) * 0.9) col = RED;
      // sun
      const sd = Math.hypot(x - 86, y - 38);
      if (sd < 8 + dab * 1.2) col = YEL;
    }
    // brush handle
    const bx = 28 + dab * 54, by = 92 - dab * 18;
    const dx = x - bx, dy = y - by;
    const along = dx * 0.6 + dy * 0.8;
    const across = dx * 0.8 - dy * 0.6;
    if (along > 0 && along < 28 && Math.abs(across) < 2.2) col = WOOD;
    if (along > 26 && along < 34 && Math.abs(across) < 3.4) col = mix(RED, BLUE, dab);
    rgba[o] = col[0]; rgba[o + 1] = col[1]; rgba[o + 2] = col[2]; rgba[o + 3] = 1;
  }
  const idx = new Uint8Array(OUT * OUT);
  for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const o = (((y * SS + sy) * RW) + (x * SS + sx)) * 4;
      r += rgba[o]; g += rgba[o + 1]; b += rgba[o + 2]; a += rgba[o + 3];
    }
    const n = SS * SS;
    if (a / n < 0.5) { idx[y * OUT + x] = 0; continue; }
    idx[y * OUT + x] = nearest(pal, r / n, g / n, b / n);
  }
  return idx;
}

export function jspaintIcon() {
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

// A store-cover screenshot of Classic Paint: teal workspace, toolbox, canvas
// with a house and sun. No canvas, no sharp: zlib is built into Node.
import { deflateSync } from 'node:zlib';
