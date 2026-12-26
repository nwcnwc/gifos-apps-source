// Procedural icon: a mahogany backgammon table, a white checker hitting a
// blot onto the bar. Pure Node, super-sample → box-downsample. Deterministic.
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;

const CARD = [20, 12, 8];
const FRAME = [58, 28, 16];
const FELT = [74, 36, 24];
const LIGHT = [212, 184, 150];
const DARK = [139, 58, 42];
const BAR = [42, 20, 14];
const IVORY_H = [255, 248, 238];
const IVORY = [200, 180, 152];
const INK_H = [74, 58, 52];
const INK = [26, 18, 16];
const GOLD = [232, 180, 64];
const GOLD2 = [255, 224, 138];

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD, FRAME, FELT, LIGHT, DARK, BAR, IVORY_H, IVORY, INK_H, INK, GOLD, GOLD2]) {
    for (let s = 0; s <= 3; s++) pal.push(mix(b, [255, 255, 255], s * 0.1).map(Math.round));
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
function inTri(x, y, x0, y0, x1, y1, x2, y2) {
  const s = (x0 - x2) * (y - y2) - (y0 - y2) * (x - x2);
  const t = (x1 - x0) * (y - y0) - (y1 - y0) * (x - x0);
  const d = (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1);
  return (s >= 0 && t >= 0 && d >= 0) || (s <= 0 && t <= 0 && d <= 0);
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const m = 8, rad = 18;
  // Close-up of the home board: bar on the left, six points, a hit onto the bar.
  const bx = 12, by = 18, bw = OUT - 24, bh = OUT - 32;
  const t = f / (FRAMES - 1);
  const COLS = 4;
  const barW = bw * 0.22;
  const pw = (bw - barW) / COLS;
  const ph = bh * 0.48;
  const hitT = Math.min(1, t * 1.12);
  const blotT = Math.max(0, (t - 0.42) / 0.58);
  function pointTri(col, top) {
    const x = bx + barW + col * pw;
    const y = top ? by : by + bh - ph;
    return { x, y, w: pw, h: ph, top };
  }
  const r = pw * 0.42;
  function stackCy(p, i) {
    return p.top ? (p.y + r + 2 + i * r * 1.62) : (p.y + p.h - r - 2 - i * r * 1.62);
  }
  const fromP = pointTri(3, false);
  const ontoP = pointTri(1, false);
  const from = { cx: fromP.x + fromP.w / 2, cy: stackCy(fromP, 1) };
  const onto = { cx: ontoP.x + ontoP.w / 2, cy: stackCy(ontoP, 0) };
  const barC = { cx: bx + barW / 2, cy: by + r + 6 };
  const flyerX = from.cx + (onto.cx - from.cx) * hitT;
  const flyerY = from.cy + (onto.cy - from.cy) * hitT - Math.sin(hitT * Math.PI) * 16;
  const blotGone = blotT > 0.06;
  const blotX = onto.cx + (barC.cx - onto.cx) * blotT;
  const blotY = onto.cy + (barC.cy - onto.cy) * blotT - Math.sin(blotT * Math.PI) * 20;
  const bot = { 0: [0, 0], 2: [0, 0], 3: [0, 0] };
  const top = { 0: [1, 1], 2: [1, 1, 1], 3: [1] };
  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = px / SS, y = py / SS;
    let col = null, a = 0;
    if (inCard(x, y, m, rad)) {
      a = 1;
      col = CARD.slice();
      if (x >= bx && x <= bx + bw && y >= by && y <= by + bh) {
        col = FRAME.slice();
        if (x > bx + 2 && x < bx + bw - 2 && y > by + 2 && y < by + bh - 2) {
          col = FELT.slice();
          if (x >= bx && x <= bx + barW) col = BAR.slice();
          for (let coln = 0; coln < COLS; coln++) {
            for (const isTop of [true, false]) {
              const p = pointTri(coln, isTop);
              const lite = (coln + (isTop ? 1 : 0)) % 2 === 0;
              const inside = p.top
                ? inTri(x, y, p.x, p.y, p.x + p.w, p.y, p.x + p.w / 2, p.y + p.h)
                : inTri(x, y, p.x, p.y + p.h, p.x + p.w, p.y + p.h, p.x + p.w / 2, p.y);
              if (inside) col = (lite ? LIGHT : DARK).slice();
            }
          }
          function paintStack(map, isTop) {
            for (const coln of Object.keys(map)) {
              const p = pointTri(+coln, isTop);
              const pcs = map[coln];
              for (let i = 0; i < pcs.length; i++) {
                const cy = stackCy(p, i);
                const cx = p.x + p.w / 2;
                const d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
                if (d <= r * r) {
                  const u = (x - (cx - 2)) / (r * 2);
                  col = pcs[i] ? mix(INK_H, INK, Math.max(0, Math.min(1, u)))
                               : mix(IVORY_H, IVORY, Math.max(0, Math.min(1, u)));
                }
              }
            }
          }
          paintStack(top, true);
          paintStack(bot, false);
          if (!blotGone) {
            const d = (x - onto.cx) * (x - onto.cx) + (y - onto.cy) * (y - onto.cy);
            if (d <= r * r) {
              const u = (x - (onto.cx - 2)) / (r * 2);
              col = mix(INK_H, INK, Math.max(0, Math.min(1, u)));
            }
          } else {
            const d = (x - blotX) * (x - blotX) + (y - blotY) * (y - blotY);
            if (d <= r * r) {
              const u = (x - (blotX - 2)) / (r * 2);
              col = mix(INK_H, INK, Math.max(0, Math.min(1, u)));
            }
          }
          const dd = (x - flyerX) * (x - flyerX) + (y - flyerY) * (y - flyerY);
          if (dd <= r * r) {
            const u = (x - (flyerX - 2)) / (r * 2);
            col = mix(IVORY_H, IVORY, Math.max(0, Math.min(1, u)));
          }
        }
      }
    }
    const o = (py * RW + px) * 4;
    if (a) { rgba[o] = col[0]; rgba[o + 1] = col[1]; rgba[o + 2] = col[2]; rgba[o + 3] = 1; }
  }
  const idx = new Uint8Array(OUT * OUT);
  for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
    let r = 0, g = 0, b = 0, a = 0, nss = SS * SS;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const o = (((y * SS + sy) * RW) + (x * SS + sx)) * 4;
      r += rgba[o]; g += rgba[o + 1]; b += rgba[o + 2]; a += rgba[o + 3];
    }
    if (a / nss < 0.5) { idx[y * OUT + x] = 0; continue; }
    idx[y * OUT + x] = nearest(pal, r / nss, g / nss, b / nss);
  }
  return idx;
}

export function backgammonIcon() {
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

import { deflateSync } from 'node:zlib';

const GLYPHS = {
  '0': [0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110],
  '1': [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  '2': [0b01110, 0b10001, 0b00001, 0b00110, 0b01000, 0b10000, 0b11111],
  '3': [0b11110, 0b00001, 0b00001, 0b01110, 0b00001, 0b00001, 0b11110],
  '4': [0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010],
  '5': [0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110],
  '6': [0b01110, 0b10000, 0b11110, 0b10001, 0b10001, 0b10001, 0b01110],
  '7': [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000],
  '8': [0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110],
  '9': [0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00001, 0b01110],
  'A': [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  'B': [0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110],
  'C': [0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110],
  'E': [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  'F': [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000],
  'H': [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  'I': [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b11111],
  'K': [0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001],
  'L': [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  'N': [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
  'O': [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  'P': [0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000],
  'R': [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  'T': [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  'U': [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  'W': [0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b11011, 0b10001],
  'Y': [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
  ' ': [0, 0, 0, 0, 0, 0, 0],
  '.': [0, 0, 0, 0, 0, 0, 0b00100],
};
