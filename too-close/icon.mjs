// The icon, drawn in code: a key seen far too close, then wider, then whole.
// Pure Node, no image library: shapes are tested point by point, super-sampled and averaged.

const DARK = [21, 23, 28], YELLOW = [255, 210, 63], MINT = [217, 236, 230], GOLD = [224, 177, 58], INK = [35, 38, 45], EDGE = [52, 58, 70];
const SCALES = [0.1, 0.18, 0.32, 0.58, 1], SPOT = [0.76, 0.58];

// ---- the key, on a 100 x 100 square ----
function inRect(x, y, x0, y0, x1, y1, g) { return x >= x0 - g && x <= x1 + g && y >= y0 - g && y <= y1 + g; }
function inKey(x, y, g) {
  const d = Math.hypot(x - 26, y - 50);
  if (d <= 17 + g && d >= 6.5 - g) return true;
  if (inRect(x, y, 41, 46, 91, 54, g)) return true;
  if (inRect(x, y, 83, 54, 87, 60, g) || inRect(x, y, 76, 54, 80, 61.5, g) || inRect(x, y, 69, 54, 73, 60, g)) return true;
  // the pointed tip
  return x > 91 - g && x <= 95 + g && Math.abs(y - 50) <= (95 + g - x);
}
function keyColour(u, v) { return inKey(u, v, 0) ? GOLD : inKey(u, v, 1.5) ? INK : MINT; }
function part(step) {
  const w = SCALES[step - 1], fit = (f) => Math.max(0, Math.min(1 - w, f - w / 2));
  return { x: fit(SPOT[0]), y: fit(SPOT[1]), w };
}

// ---- one icon frame: a dark card, the picture in a viewfinder, five pips for the step ----
const OUT = 128, SS = 3;
function iconPixel(x, y, step) {
  const m = 4, r = 24, lo = m, hi = OUT - m;
  if (x < lo || x > hi || y < lo || y > hi) return null;
  const cx = Math.min(Math.max(x, lo + r), hi - r), cy = Math.min(Math.max(y, lo + r), hi - r);
  if (Math.hypot(x - cx, y - cy) > r) return null;
  const w0 = 20, w1 = 108, y0 = 14, y1 = 102;
  // corner brackets just outside the picture
  const bx = Math.min(Math.abs(x - (w0 - 5)), Math.abs(x - (w1 + 5))), by = Math.min(Math.abs(y - (y0 - 5)), Math.abs(y - (y1 + 5)));
  const nearX = Math.min(x - (w0 - 7), (w1 + 7) - x), nearY = Math.min(y - (y0 - 7), (y1 + 7) - y);
  if (nearX >= 0 && nearY >= 0 && ((bx <= 2 && nearY <= 22) || (by <= 2 && nearX <= 22))) return YELLOW;
  if (x >= w0 && x <= w1 && y >= y0 && y <= y1) {
    const p = part(step);
    return keyColour((p.x + ((x - w0) / (w1 - w0)) * p.w) * 100, (p.y + ((y - y0) / (y1 - y0)) * p.w) * 100);
  }
  // pips: how wide the view is now
  if (y >= 110 && y <= 117) {
    for (let i = 0; i < 5; i++) { const px = 30 + i * 15; if (x >= px && x <= px + 9) return i < step ? YELLOW : EDGE; }
  }
  return DARK;
}
function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t].map(Math.round); }
function palette() {
  const pal = [[0, 0, 0], DARK, YELLOW, MINT, GOLD, INK, EDGE];
  for (const [a, b] of [[DARK, YELLOW], [DARK, MINT], [MINT, GOLD], [MINT, INK], [GOLD, INK], [YELLOW, MINT], [DARK, EDGE], [YELLOW, GOLD], [DARK, GOLD], [EDGE, YELLOW]]) {
    for (const t of [0.25, 0.5, 0.75]) pal.push(mix(a, b, t));
  }
  return pal;
}
function nearest(pal, r, g, b) {
  let bi = 1, bd = 1e9;
  for (let i = 1; i < pal.length; i++) { const p = pal[i], d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2; if (d < bd) { bd = d; bi = i; } }
  return bi;
}
function iconFrame(pal, step) {
  const idx = new Uint8Array(OUT * OUT);
  for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const c = iconPixel(x + (sx + 0.5) / SS, y + (sy + 0.5) / SS, step);
      if (c) { r += c[0]; g += c[1]; b += c[2]; a++; }
    }
    idx[y * OUT + x] = a < SS * SS / 2 ? 0 : nearest(pal, r / a, g / a, b / a);
  }
  return idx;
}
// The animated icon for the App GIF: the view widens step by step and rests on the whole key.
// It also starts there: a list that shows only the first frame then shows the key, not a plain yellow square.
export function tooCloseIcon() {
  const pal = palette(), byStep = [1, 2, 3, 4, 5].map((s) => iconFrame(pal, s));
  const frames = [4, 4, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4].map((i) => byStep[i]);
  const CT = 64, flat = new Array(CT * 3).fill(0);
  pal.forEach((p, i) => { flat[i * 3] = p[0]; flat[i * 3 + 1] = p[1]; flat[i * 3 + 2] = p[2]; });
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 6, frames, delayCs: 45, transparentIndex: 0 };
}
