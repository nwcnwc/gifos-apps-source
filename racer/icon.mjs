// Procedural icon for Racer: a rounded card looking down an Outrun dusk
// highway. The centre dashes race toward the camera across the frames, and
// the sun breathes. Pure Node — no canvas. Super-sample → box-downsample →
// small palette. Deterministic, so builds reproduce byte for byte.
import { deflateSync } from 'node:zlib';

const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;

const CARD = [18, 10, 24];
const SKY_TOP = [28, 16, 64];
const SKY_MID = [180, 48, 110];
const SKY_HOR = [255, 140, 64];
const SUN = [255, 220, 120];
const SUN_RIM = [255, 92, 64];
const ROAD = [48, 42, 52];
const ROAD_L = [72, 64, 76];
const GRASS_L = [18, 70, 48];
const GRASS_D = [10, 40, 28];
const RUMBLE_A = [210, 50, 48];
const RUMBLE_B = [236, 236, 232];
const DASH = [255, 214, 80];
const PALM = [6, 18, 12];
const PALM_D = [4, 10, 8];
const CAR = [210, 36, 48];
const CAR_HI = [255, 92, 80];
const WHITE = [248, 240, 228];

function mix(a, b, t) {
  t = Math.max(0, Math.min(1, t));
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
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
function buildPalette() {
  const pal = [[0, 0, 0]];
  const bases = [CARD, SKY_TOP, SKY_MID, SKY_HOR, SUN, SUN_RIM, ROAD, ROAD_L,
                 GRASS_L, GRASS_D, RUMBLE_A, RUMBLE_B, DASH, PALM, CAR, CAR_HI, WHITE];
  for (const b of bases) {
    pal.push(b);
    pal.push(mix(b, [255, 255, 255], 0.22).map(Math.round));
    pal.push(mix(b, [0, 0, 0], 0.28).map(Math.round));
  }
  for (let i = 1; i <= 5; i++) pal.push(mix(SKY_TOP, SKY_MID, i / 6).map(Math.round));
  for (let i = 1; i <= 4; i++) pal.push(mix(SKY_MID, SKY_HOR, i / 5).map(Math.round));
  return pal;
}
function nearest(pal, r, g, b) {
  let best = 1, bd = Infinity;
  for (let i = 1; i < pal.length; i++) {
    const p = pal[i];
    const d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

function palm(x, y, px, py, h) {
  // trunk
  const tx = px, ty0 = py, ty1 = py - h;
  const onTrunk = x >= tx - 1.2 && x <= tx + 1.2 && y <= ty0 && y >= ty1;
  // fronds: a few arcs from the crown
  let onFrond = false;
  if (y < ty1 + 4) {
    const dx = x - tx, dy = y - ty1;
    const d = Math.hypot(dx, dy);
    onFrond = d < h * 0.45 && (Math.abs(dy) < 3.2 || Math.abs(dx) > 2);
  }
  return onTrunk || onFrond;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const HORIZON = OUT * 0.46;
  const cx = OUT / 2;
  const t = f / FRAMES;
  const scroll = t; // dashes race toward us
  const sunPulse = 0.55 + 0.45 * Math.sin(t * Math.PI * 2);
  const sunR = 11 + sunPulse * 2.2;

  for (let py = 0; py < RW; py++) {
    for (let px = 0; px < RW; px++) {
      const x = px / SS, y = py / SS;
      const o = (py * RW + px) * 4;
      if (!inCard(x, y, 4, 18)) continue;

      let col;
      if (y < HORIZON) {
        const k = y / HORIZON;
        col = k < 0.55
          ? mix(SKY_TOP, SKY_MID, k / 0.55)
          : mix(SKY_MID, SKY_HOR, (k - 0.55) / 0.45);
        const sx = x - cx, sy = y - (HORIZON - 2);
        const sd = Math.hypot(sx, sy);
        if (sd < sunR) col = mix(SUN_RIM, SUN, 1 - sd / sunR);
        else if (sd < sunR * 2.4) {
          const g = 1 - (sd - sunR) / (sunR * 1.4);
          col = mix(col, SUN_RIM, g * g * 0.55 * sunPulse);
        }
        // two palm silhouettes on the skyline
        if (palm(x, y, 22, HORIZON + 1, 28) || palm(x, y, 108, HORIZON + 2, 24))
          col = PALM;
      } else {
        const d = (y - HORIZON) / (OUT - HORIZON); // 0 horizon, 1 bottom
        const half = 6 + d * (OUT * 0.52);
        const left = cx - half, right = cx + half;
        if (x < left || x > right) {
          col = mix(GRASS_D, GRASS_L, d);
          if (palm(x, y, 14, OUT - 8, 38) || palm(x, y, 118, OUT - 4, 32))
            col = PALM;
        } else {
          col = mix(ROAD, ROAD_L, d * 0.6);
          const rumble = half * 0.08;
          const onR = (x > left && x < left + rumble) || (x < right && x > right - rumble);
          if (onR) col = (((y * 0.35 + f) | 0) % 2) ? RUMBLE_A : RUMBLE_B;
          // centre dashes, scrolling
          const lane = (x - cx);
          if (Math.abs(lane) < 1.4 + d * 1.2) {
            const z = 1 / Math.max(0.04, d);
            const stripe = ((z * 0.35 + scroll * 8) % 2);
            if (stripe < 1) col = DASH;
          }
        }
      }

      // the car, bottom centre — a red wedge with a windshield
      const carY0 = OUT - 28, carY1 = OUT - 10;
      if (y >= carY0 && y <= carY1) {
        const cy = (y - carY0) / (carY1 - carY0);
        const hw = 7 + cy * 14;
        if (Math.abs(x - cx) < hw) {
          col = mix(CAR, CAR_HI, 1 - cy);
          if (cy < 0.42 && Math.abs(x - cx) < hw * 0.55) col = mix(col, [80, 160, 200], 0.45);
        }
      }

      rgba[o] = col[0]; rgba[o + 1] = col[1]; rgba[o + 2] = col[2]; rgba[o + 3] = 1;
    }
  }

  const idx = new Uint8Array(OUT * OUT);
  for (let y = 0; y < OUT; y++) {
    for (let x = 0; x < OUT; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      const n = SS * SS;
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

export function racerIcon() {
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
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 6, frames, delayCs: 8, transparentIndex: 0 };
}

const GLYPHS = {
  A: [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  C: [0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110],
  E: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  H: [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  I: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b11111],
  L: [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  M: [0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001],
  N: [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
  P: [0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000],
  R: [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  S: [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  T: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  ' ': [0, 0, 0, 0, 0, 0, 0],
  '.': [0, 0, 0, 0, 0, 0b00100, 0b00100],
  '0': [0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110],
  '1': [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  '2': [0b01110, 0b10001, 0b00001, 0b00110, 0b01000, 0b10000, 0b11111],
  '4': [0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010],
  '6': [0b00110, 0b01000, 0b10000, 0b11110, 0b10001, 0b10001, 0b01110],
  '8': [0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110],
};
