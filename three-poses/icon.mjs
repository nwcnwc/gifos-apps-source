// The icon: one cut-paper person who freezes in three poses, each on its own sheet of coloured paper.
// Pure Node: shapes are filled from the numbers in figures.js at three times the size, then averaged down.
import { createRequire } from 'node:module';
createRequire(import.meta.url)('./figures.js');
const ART = globalThis.ThreePosesArt;
const OUT = 128, SS = 3;
const BLUE = [29, 63, 209], SHEETS = [[255, 198, 46], [255, 122, 47], [255, 157, 181]], WHITE = [255, 250, 240];

function cubic(p, n) {
  const out = [];
  for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; out.push([0, 1].map((k) => u * u * u * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t * t * t * p[3][k])); }
  return out;
}
const BODY = [].concat(
  cubic([[29, 58], [30, 51], [40, 50], [46, 48]], 10), [[46, 40], [54, 40]], cubic([[54, 48], [60, 50], [70, 51], [71, 58]], 10),
  cubic([[71, 58], [71, 72], [65, 80], [67, 101]], 10), cubic([[33, 101], [35, 80], [29, 72], [29, 58]], 10));
function inside(poly, x, y) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
function near(x, y, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}
function onArm(x, y, s, a) { return near(x, y, s[0], s[1], a[0], a[1]) < ART.ARM / 2 || near(x, y, a[0], a[1], a[2], a[3]) < ART.ARM / 2 || Math.hypot(x - a[2], y - a[3]) < ART.HAND; }
function figure(p, x, y) {
  const r = (-p.h * 2 * Math.PI) / 180, dx = x - 50, dy = y - 42, hx = 50 + dx * Math.cos(r) - dy * Math.sin(r), hy = 42 + dx * Math.sin(r) + dy * Math.cos(r);
  if (((hx - 50 - p.h) / 11.5) ** 2 + ((hy - 29) / 14.5) ** 2 <= 1) return true;
  return inside(BODY, x, y) || onArm(x, y, ART.SHOULDER.l, p.l) || onArm(x, y, ART.SHOULDER.r, p.r);
}
// a sheet of paper with four corners that are not quite square
const SHEET = [[7, 5], [122, 8], [120, 123], [5, 120]];
function pixel(p, k, x, y) {
  if (!inside(SHEET, x, y)) return null;
  // three dots along the bottom say which pose this is
  for (let i = 0; i < 3; i++) if (Math.hypot(x - (46 + i * 18), y - 112) < 6.4) return i <= k ? WHITE : BLUE;
  if (y > 101) return BLUE;
  return figure(p, (x - 9) / 1.1, (y - 3) / 0.98) ? BLUE : SHEETS[k];
}
export function posesIcon() {
  const pal = [[0, 0, 0], BLUE, WHITE, ...SHEETS];
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  for (const s of [WHITE, ...SHEETS]) for (const t of [0.17, 0.33, 0.5, 0.67, 0.83]) pal.push(mix(BLUE, s, t));
  const near2 = (c) => { let bi = 1, bd = 1e9; for (let i = 1; i < pal.length; i++) { const d = pal[i].reduce((a, v, j) => a + (v - c[j]) ** 2, 0); if (d < bd) { bd = d; bi = i; } } return bi; };
  const frames = ART.SETS[0].map((nm, k) => {
    const idx = new Uint8Array(OUT * OUT);
    for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
      const sum = [0, 0, 0]; let a = 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const c = pixel(ART.POSES[nm], k, x + (sx + 0.5) / SS, y + (sy + 0.5) / SS);
        if (c) { a++; for (let i = 0; i < 3; i++) sum[i] += c[i]; }
      }
      idx[y * OUT + x] = a < (SS * SS) / 2 ? 0 : near2(sum.map((v) => v / a));
    }
    return idx;
  });
  const CT = 64, flat = new Array(CT * 3).fill(0);
  pal.forEach((c, i) => { flat[i * 3] = c[0]; flat[i * 3 + 1] = c[1]; flat[i * 3 + 2] = c[2]; });
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 6, frames, delayCs: 90, transparentIndex: 0 };
}
