// Procedural Server Survival icon: a rack of servers taking a traffic spike.
// Unique cover — not a heatmap. 128 animated icon + 1200×720 screenshotPng.
import { deflateSync } from 'node:zlib';

const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;
const CARD = [10, 14, 18], CARD_D = [6, 8, 12];
const RACK = [18, 28, 32], RACK_D = [12, 18, 22];
const TEAL = [0, 255, 133], TEAL_D = [0, 160, 90];
const BLUE = [59, 130, 246], ORANGE = [249, 115, 22];
const YELLOW = [250, 204, 21], CYAN = [34, 211, 238];
const RED = [239, 68, 68], PURPLE = [168, 85, 247];
const FUCHSIA = [232, 121, 249], INK = [226, 232, 240];
const FLOOR = [15, 23, 42];

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD, CARD_D, RACK, RACK_D, TEAL, TEAL_D, BLUE, ORANGE, YELLOW, CYAN, RED, PURPLE, FUCHSIA, INK, FLOOR]) {
    for (let s = 0; s <= 2; s++) pal.push(mix(b, [255, 255, 255], s * 0.12).map(Math.round));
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
  const cx = Math.min(Math.max(x, lo + r), hi - r), cy = Math.min(Math.max(y, lo + r), hi - r);
  if (x >= lo + r && x <= hi - r) return true;
  if (y >= lo + r && y <= hi - r) return true;
  return (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r;
}
function inRR(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r), cy = Math.min(Math.max(y, y0 + r), y1 - r);
  if (x >= x0 + r && x <= x1 - r) return true;
  if (y >= y0 + r && y <= y1 - r) return true;
  return (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r;
}

const PKT = [TEAL, BLUE, ORANGE, YELLOW, CYAN, FUCHSIA, RED];

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const t = f / FRAMES;
  const m = 8, rad = 18;
  const spike = Math.max(0, Math.sin(t * Math.PI * 2));
  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = px / SS, y = py / SS;
    if (!inCard(x, y, m, rad)) continue;
    let col = mix(CARD, CARD_D, Math.max(0, Math.min(1, (y - m) / (OUT - 2 * m))));
    if (y > 104) col = mix(FLOOR, CARD, (y - 104) / 16);

    // Floor grid
    if (y > 100 && ((x | 0) % 10 === 0 || (y | 0) % 6 === 0)) col = mix(col, TEAL_D, 0.25);

    // Three server racks, isometric-ish slabs
    const racks = [
      { x0: 70, y0: 36, w: 18, h: 62, shade: 0 },
      { x0: 86, y0: 42, w: 18, h: 58, shade: 0.15 },
      { x0: 102, y0: 48, w: 16, h: 52, shade: 0.3 }
    ];
    for (let ri = 0; ri < racks.length; ri++) {
      const rk = racks[ri];
      if (x >= rk.x0 && x <= rk.x0 + rk.w && y >= rk.y0 && y <= rk.y0 + rk.h) {
        col = mix(RACK, RACK_D, rk.shade + (x - rk.x0) / rk.w * 0.3);
        const row = ((y - rk.y0) / 5) | 0;
        const ledY = rk.y0 + row * 5 + 2;
        const ledX = rk.x0 + 4 + (row % 3) * 4;
        const blink = ((row + f + ri) % 4) === 0;
        if (Math.abs(y - ledY) < 1.1 && Math.abs(x - ledX) < 1.4) {
          col = blink ? TEAL : TEAL_D;
        }
        if (y < rk.y0 + 3) col = mix(col, INK, 0.15);
      }
    }

    // Firewall slab (purple) in front of the first rack
    if (inRR(x, y, 62, 44, 70, 98, 2)) {
      col = mix(PURPLE, [80, 40, 120], (y - 44) / 54);
      if (((x + y + f) | 0) % 7 === 0) col = mix(col, INK, 0.35);
    }

    const o = (py * RW + px) * 4;
    rgba[o] = col[0]; rgba[o + 1] = col[1]; rgba[o + 2] = col[2]; rgba[o + 3] = 1;
  }

  // Packets streaming left → racks. A red spike swells mid-loop then dies on the wall.
  const nPkt = 28 + Math.round(spike * 22);
  for (let i = 0; i < nPkt; i++) {
    const kind = i === 0 || (i % 7 === 0 && spike > 0.45) ? 6 : i % 6;
    const speed = 0.55 + (i % 5) * 0.08;
    const along = ((t * speed + i * 0.037) % 1);
    const px = 14 + along * 52;
    const py = 48 + (i % 9) * 5.2 + Math.sin(t * 6 + i) * 1.5;
    const col = PKT[kind];
    const radP = kind === 6 ? 2.2 + spike * 1.4 : 1.6;
    if (kind === 6 && along > 0.82) continue; // eaten by the firewall
    for (let sy = -2; sy <= 2; sy++) for (let sx = -2; sx <= 2; sx++) {
      const x = px + sx, y = py + sy;
      if (x < 0 || y < 0 || x >= OUT || y >= OUT) continue;
      if (!inCard(x, y, m, rad)) continue;
      if (sx * sx + sy * sy > radP * radP) continue;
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
    if (a / nn < 0.5) { idx[y * OUT + x] = 0; continue; }
    idx[y * OUT + x] = nearest(pal, r / nn, g / nn, b / nn);
  }
  return idx;
}

export function serverSurvivalIcon() {
  const pal = buildPalette();
  const frames = [];
  for (let f = 0; f < FRAMES; f++) frames.push(frameIndices(pal, f));
  const CT = 64, flat = new Array(CT * 3).fill(0);
  for (let i = 0; i < pal.length && i < CT; i++) {
    flat[i * 3] = pal[i][0] | 0; flat[i * 3 + 1] = pal[i][1] | 0; flat[i * 3 + 2] = pal[i][2] | 0;
  }
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 6, frames, delayCs: 10, transparentIndex: 0 };
}

const GLYPHS = {
  A: [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  B: [0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110],
  C: [0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110],
  D: [0b11110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b11110],
  E: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  F: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000],
  G: [0b01110, 0b10001, 0b10000, 0b10111, 0b10001, 0b10001, 0b01110],
  H: [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  I: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b11111],
  K: [0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001],
  L: [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  M: [0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001],
  N: [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
  O: [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  P: [0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000],
  Q: [0b01110, 0b10001, 0b10001, 0b10001, 0b10101, 0b10010, 0b01101],
  R: [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  S: [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  T: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  U: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  V: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b00100],
  W: [0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b11011, 0b10001],
  Y: [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
  ' ': [0, 0, 0, 0, 0, 0, 0],
  '.': [0, 0, 0, 0, 0, 0b00100, 0b00100],
  '-': [0, 0, 0, 0b11111, 0, 0, 0],
  '/': [0b00001, 0b00010, 0b00100, 0b00100, 0b01000, 0b10000, 0b10000],
  '%': [0b10001, 0b10010, 0b00100, 0b00100, 0b01000, 0b10001, 0b10001],
  $: [0b00100, 0b01111, 0b10100, 0b01110, 0b00101, 0b11110, 0b00100],
  '0': [0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110],
  '1': [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  '2': [0b01110, 0b10001, 0b00001, 0b00110, 0b01000, 0b10000, 0b11111],
  '4': [0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010],
  '5': [0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110]
};
