// Procedural Bowling icon: a dark rounded card, a wooden lane, ten pins,
// a red ball that rolls up the alley across the frames.
// Pure Node, super-sample → box-downsample → small palette; deterministic.
import { deflateSync } from 'node:zlib';

const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;

const CARD = [18, 14, 18];
const WOOD = [168, 118, 62];
const WOOD_D = [110, 70, 32];
const GUTTER = [36, 40, 48];
const BALL = [196, 48, 36];
const BALL_L = [240, 120, 96];
const PIN = [240, 236, 228];
const STRIPE = [196, 48, 40];
const PIT = [20, 16, 18];
const GOLD = [232, 196, 96];

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD, WOOD, WOOD_D, GUTTER, BALL, BALL_L, PIN, STRIPE, PIT, GOLD]) {
    for (let s = 0; s <= 3; s++) pal.push(mix(b, [255, 255, 255], s * 0.1).map(Math.round));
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
function dist2(x, y, cx, cy) { return (x - cx) * (x - cx) + (y - cy) * (y - cy); }

function pinPos() {
  const cx = 64, top = 28, rowH = 7, sp = 7;
  const rows = [[0], [-0.5, 0.5], [-1, 0, 1], [-1.5, -0.5, 0.5, 1.5]];
  const out = [];
  rows.forEach((row, r) => {
    row.forEach((k) => out.push({ x: cx + k * sp, y: top + r * rowH }));
  });
  return out;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const t = f / FRAMES;
  const ballY = 98 - t * 58;
  const ballX = 64 + Math.sin(t * Math.PI) * 4;
  const pins = pinPos();
  const fallen = t > 0.72 ? 3 : 0;
  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = (px + 0.5) / SS, y = (py + 0.5) / SS;
    const o = (py * RW + px) * 4;
    if (!inCard(x, y, 6, 18)) continue;
    let col = mix(CARD, PIT, y / OUT);
    const laneL = 40 + (y - 24) * 0.18;
    const laneR = 88 - (y - 24) * 0.18;
    const gutL = laneL - 6, gutR = laneR + 6;
    if (y > 22 && y < 108 && x > gutL && x < gutR) col = GUTTER;
    if (y > 22 && y < 108 && x > laneL && x < laneR) {
      const u = (x - laneL) / (laneR - laneL);
      col = mix(WOOD_D, WOOD, 0.35 + 0.5 * Math.sin(u * Math.PI));
    }
    if (y > 22 && y < 32 && x > laneL - 4 && x < laneR + 4) col = PIT;
    for (let i = 0; i < pins.length; i++) {
      const p = pins[i];
      const down = i < fallen && t > 0.72;
      if (down) {
        if (dist2(x, y, p.x + 4, p.y + 2) < 3.2 * 3.2) col = mix(PIN, WOOD, 0.2);
      } else if (dist2(x, y, p.x, p.y) < 2.6 * 2.6) {
        col = PIN;
        if (y > p.y - 1 && y < p.y + 0.6) col = STRIPE;
      }
    }
    const br = 7.2 - t * 2.2;
    if (dist2(x, y, ballX, ballY) <= br * br) {
      const u = (x - (ballX - br)) / (br * 2);
      col = mix(BALL_L, BALL, Math.max(0, Math.min(1, u)));
    }
    rgba[o] = col[0]; rgba[o + 1] = col[1]; rgba[o + 2] = col[2]; rgba[o + 3] = 1;
  }
  const idx = new Uint8Array(OUT * OUT);
  for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
    let r = 0, g = 0, b = 0, a = 0, n = SS * SS;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const o = (((y * SS + sy) * RW) + (x * SS + sx)) * 4;
      r += rgba[o]; g += rgba[o + 1]; b += rgba[o + 2]; a += rgba[o + 3];
    }
    if (a / n < 0.5) { idx[y * OUT + x] = 0; continue; }
    idx[y * OUT + x] = nearest(pal, r / n, g / n, b / n);
  }
  return idx;
}

export function bowlingIcon() {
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
