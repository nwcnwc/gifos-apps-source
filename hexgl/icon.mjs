// Procedural HexGL icon: a cyan hex-track and an orange dart ship that
// surges toward the camera. Transparent sticker, dark outline, reads at 64px.
import { deflateSync } from 'node:zlib';

const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;

const SKY_A = [8, 16, 28];
const SKY_B = [42, 88, 120];
const HEX = [40, 150, 196];
const HEX_D = [18, 70, 96];
const LINE = [180, 230, 255];
const SHIP = [246, 100, 57];
const SHIP_HI = [255, 180, 90];
const GLOW = [80, 200, 255];
const WHITE = [240, 248, 255];
const INK = [6, 10, 16];

function mix(a, b, t) {
  t = Math.max(0, Math.min(1, t));
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function inDisk(x, y, cx, cy, r) {
  const dx = x - cx, dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [SKY_A, SKY_B, HEX, HEX_D, LINE, SHIP, SHIP_HI, GLOW, WHITE, INK]) {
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

function hexDist(px, py, cx, cy, r) {
  const x = Math.abs(px - cx), y = Math.abs(py - cy);
  return Math.max(x * 0.866 + y * 0.5, y) - r;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const t = f / FRAMES;
  const zoom = 0.72 + t * 0.55;
  const shipY = 78 - t * 10;
  const shipS = 0.85 + t * 0.55;
  for (let py = 0; py < RW; py++) {
    for (let px = 0; px < RW; px++) {
      const x = px / SS, y = py / SS;
      if (!inDisk(x, y, 64, 64, 58)) continue;
      let col = mix(SKY_A, SKY_B, Math.max(0, Math.min(1, (y - 20) / 70)));
      const cx = 64, cy = 58;
      const u = (x - cx) / zoom, v = (y - cy) / zoom + t * 18;
      const hx = ((u / 18) % 1 + 1) % 1 - 0.5;
      const hy = ((v / 20) % 1 + 1) % 1 - 0.5;
      const hd = hexDist(hx * 18, hy * 20, 0, 0, 7.2);
      if (Math.abs(hd) < 1.15 && y > 28) col = mix(HEX, LINE, 0.35);
      else if (hd < 0 && y > 30) col = mix(HEX_D, HEX, 0.45 + 0.2 * Math.sin((v + u) * 0.2));
      // vanishing lines
      const dx = x - 64;
      const vanishing = Math.abs(dx) - (y - 24) * 0.42;
      if (y > 30 && Math.abs(vanishing) < 1.4) col = LINE;
      // ship dart
      const sx = 64, sy = shipY;
      const dxs = x - sx, dys = y - sy;
      const onBody = dys > -10 * shipS && dys < 14 * shipS && Math.abs(dxs) < (14 * shipS - dys * 0.55);
      const onWing = dys > 2 * shipS && dys < 10 * shipS && Math.abs(dxs) > 4 * shipS && Math.abs(dxs) < 16 * shipS - (dys - 2 * shipS);
      const onTrail = dys > 12 * shipS && dys < 22 * shipS && Math.abs(dxs) < 3.2 * shipS;
      if (onTrail) col = mix(GLOW, SHIP_HI, (f % 3) / 3);
      else if (onWing) col = SHIP;
      else if (onBody) col = dys < 0 ? SHIP_HI : SHIP;
      const rim = Math.abs(Math.hypot(x - 64, y - 64) - 57);
      if (rim < 1.6) col = mix(INK, HEX, 0.25);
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

export function hexglIcon() {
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
