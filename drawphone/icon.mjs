// The icon, drawn in code: a sheet of paper on a night-blue desk. A marker draws a cat, then a speech bubble pops up
// with "?", and turns green with a tick: somebody got it. Thick lines, so it reads at 64 px.
const OUT = 128, SS = 3, FRAMES = 18;
const DESK = [29, 31, 71], PAPER = [255, 250, 240], SHADE = [16, 17, 42], INK = [29, 27, 51],
  CORAL = [255, 90, 78], SUN = [255, 201, 60], MINT = [31, 174, 120], WHITE = [255, 255, 255];
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

// solid colours and the steps between those that meet: clean edges from few colours
const PALETTE = [[0, 0, 0]];
for (const [a, b] of [[DESK, PAPER], [DESK, SHADE], [PAPER, INK], [PAPER, SHADE], [PAPER, CORAL], [DESK, SUN], [PAPER, SUN], [SUN, INK], [PAPER, MINT], [MINT, WHITE], [DESK, MINT], [CORAL, INK], [SUN, SHADE]]) for (let i = 0; i <= 4; i++) PALETTE.push(mix(a, b, i / 4));
const near = new Map();
function nearest(r, g, b) {
  const key = (r << 16) | (g << 8) | b;
  if (near.has(key)) return near.get(key);
  let at = 1, best = 1e9;
  for (let i = 1; i < PALETTE.length; i++) { const p = PALETTE[i], d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2; if (d < best) { best = d; at = i; } }
  near.set(key, at); return at;
}
function inBox(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  return Math.hypot(x - Math.min(Math.max(x, x0 + r), x1 - r), y - Math.min(Math.max(y, y0 + r), y1 - r)) <= r;
}
function toSeg(x, y, [x1, y1, x2, y2]) {
  const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / l)) : 0;
  return Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
}
// one line without lifting the pen: a head with two ears; then the eyes and the mouth
const CAT = [[34, 78, 31, 40], [31, 40, 46, 53], [46, 53, 64, 53], [64, 53, 79, 40], [79, 40, 76, 78], [76, 78, 66, 92], [66, 92, 44, 92], [44, 92, 34, 78],
  [47, 68, 47, 70], [63, 68, 63, 70], [49, 80, 55, 84], [55, 84, 61, 80]];
const LENGTHS = CAT.map(([a, b, c, d]) => Math.hypot(c - a, d - b) + 3), TOTAL = LENGTHS.reduce((a, b) => a + b, 0);
const MARK = [[89, 32, 92, 28], [92, 28, 98, 28], [98, 28, 101, 32], [101, 32, 100, 36], [100, 36, 95, 40], [95, 40, 95, 43], [95, 50, 95, 50.5]], TICK = [[86, 39, 93, 46], [93, 46, 105, 30]];

function frame(f) {
  const drawn = Math.min(1, (f + 1) / 11), pop = f < 11 ? 0 : f === 11 ? 0.75 : 1, got = f >= 15;
  const lines = []; let left = drawn * TOTAL, tip = null;
  CAT.forEach(([a, b, c, d], i) => { if (left <= 0) return; const t = Math.min(1, left / LENGTHS[i]); tip = [a + (c - a) * t, b + (d - b) * t]; lines.push([a, b, tip[0], tip[1]]); left -= LENGTHS[i]; });
  if (drawn >= 1) tip = null;
  const colour = (x, y) => {
    if (!inBox(x, y, 4, 4, 124, 124, 26)) return null;
    let c = DESK;
    if (inBox(x, y, 17, 24, 93, 112, 7)) c = SHADE;
    if (inBox(x, y, 17, 20, 93, 107, 7)) c = PAPER;
    if (c === PAPER && lines.some((s) => toSeg(x, y, s) < 3.4)) c = INK;
    if (x > 40 && x < 70 && y > 14 && y < 25) c = SUN;                                       // tape
    if (tip) {                                                                              // the marker, from its tip up to the right
      const u = ((x - tip[0]) + (tip[1] - y)) / Math.SQRT2, v = ((x - tip[0]) - (tip[1] - y)) / Math.SQRT2;
      if (u > -1 && u <= 9 && Math.abs(v) < 1.5 + u * 0.5) c = INK;
      if (u > 9 && u < 46 && Math.abs(v) < 6.5) c = u > 38 ? SUN : CORAL;
    }
    if (pop) {                                                                              // the bubble grows from its corner
      const bx = 74 + (x - 74) / pop, by = 60 + (y - 60) / pop;
      if (inBox(bx, by, 72, 16, 119, 58, 15) || (bx > 76 && bx < 92 && by > 50 && by < 50 + (92 - bx) * 1.1)) {
        c = got ? MINT : SUN;
        if ((got ? TICK : MARK).some((s) => toSeg(bx, by, s) < (got ? 4 : 3.4))) c = got ? WHITE : INK;
      }
    }
    return c;
  };
  const idx = new Uint8Array(OUT * OUT);
  for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) { const c = colour(x + (sx + 0.5) / SS, y + (sy + 0.5) / SS); if (c) { r += c[0]; g += c[1]; b += c[2]; n++; } }
    if (n * 2 >= SS * SS) idx[y * OUT + x] = nearest(Math.round(r / n), Math.round(g / n), Math.round(b / n));
  }
  return idx;
}

export function drawphoneIcon() {
  const CT = 128, flat = new Array(CT * 3).fill(0), frames = [];
  PALETTE.slice(0, CT).forEach((p, i) => { flat[i * 3] = p[0]; flat[i * 3 + 1] = p[1]; flat[i * 3 + 2] = p[2]; });
  for (let f = 0; f < FRAMES; f++) frames.push(frame(f));
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 7, frames, delayCs: 14, transparentIndex: 0 };
}
