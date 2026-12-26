// Procedural Matter Sandbox icon: a coloured stack that leans and collapses.
// Cover paints a real stepped world (bodies from the engine). Pure Node.

const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 14;

const CARD = [11, 13, 20];
const CARD_D = [6, 8, 14];
const INK = [14, 16, 22];
const ORANGE = [241, 150, 72];
const GOLD = [245, 210, 89];
const RED = [245, 90, 60];
const NAVY = [6, 62, 123];
const CREAM = [236, 236, 209];
const TEAL = [78, 205, 196];
const ROCK = [196, 92, 56];
const FLOOR = [26, 32, 48];
const FILLS = [ORANGE, GOLD, RED, NAVY, CREAM, TEAL];

function mix(a, b, t) {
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
  for (const b of [CARD, CARD_D, INK, FLOOR, ROCK, ...FILLS]) {
    for (let s = 0; s <= 3; s++) pal.push(mix(b, [255, 255, 255], s * 0.12).map(Math.round));
    pal.push(mix(b, [0, 0, 0], 0.45).map(Math.round));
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

function xformBox(cx, cy, w, h, rot) {
  const hw = w / 2, hh = h / 2;
  const c = Math.cos(rot), s = Math.sin(rot);
  const corners = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  const out = [];
  for (const p of corners) {
    out.push(c * p[0] - s * p[1] + cx, s * p[0] + c * p[1] + cy);
  }
  return out;
}
function inPoly(px, py, pts) {
  let inside = false;
  const n = pts.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = pts[i * 2], yi = pts[i * 2 + 1];
    const xj = pts[j * 2], yj = pts[j * 2 + 1];
    const inter = ((yi > py) !== (yj > py)) &&
      (px < (xj - xi) * (py - yi) / ((yj - yi) || 1e-9) + xi);
    if (inter) inside = !inside;
  }
  return inside;
}
function distSeg(px, py, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-8) return Math.hypot(px - x0, py - y0);
  let t = ((px - x0) * dx + (py - y0) * dy) / l2;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  return Math.hypot(px - (x0 + t * dx), py - (y0 + t * dy));
}
function distPoly(px, py, pts) {
  let best = 1e9;
  const n = pts.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const d = distSeg(px, py, pts[i * 2], pts[i * 2 + 1], pts[j * 2], pts[j * 2 + 1]);
    if (d < best) best = d;
  }
  return best;
}

// 1+2+3+4 pyramid. A rock flies in from the left, knocks the stack over.
function boxesFor(f) {
  const t = f / (FRAMES - 1);
  const hit = Math.max(0, (t - 0.18) / 0.82);
  const fall = hit * hit;
  const rows = [
    { y: 86, xs: [40, 56, 72, 88], delay: 0.16 },
    { y: 70, xs: [48, 64, 80], delay: 0.08 },
    { y: 54, xs: [56, 72], delay: 0.02 },
    { y: 38, xs: [64], delay: 0 }
  ];
  const boxes = [];
  let k = 0;
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    for (let i = 0; i < row.xs.length; i++) {
      const local = Math.max(0, Math.min(1, (fall - row.delay) / 0.7));
      const lean = local * (0.35 + i * 0.12);
      const dx = local * (10 + i * 6 + (3 - r) * 4);
      const dy = local * local * (38 + r * 2);
      const rot = lean * (i % 2 === 0 ? 1 : -0.7) + local * 0.9 * (r - 1);
      boxes.push({
        pts: xformBox(row.xs[i] + dx, row.y + dy, 15, 14, rot),
        color: FILLS[k % FILLS.length]
      });
      k++;
    }
  }
  const rockT = Math.min(1, t / 0.42);
  const rx = 22 + rockT * 40;
  const ry = 58 - Math.sin(rockT * Math.PI) * 8;
  boxes.push({
    circle: true, x: rx, y: ry, r: 6, color: ROCK
  });
  return boxes;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const boxes = boxesFor(f);
  for (let py = 0; py < RW; py++) {
    for (let px = 0; px < RW; px++) {
      const x = px / SS, y = py / SS;
      if (!inCard(x, y, 6, 20)) continue;
      let col = mix(CARD, CARD_D, Math.max(0, Math.min(1, (y - 6) / (OUT - 12))));
      if (y > 98 && y < 108 && x > 22 && x < 106) col = FLOOR;
      for (let i = 0; i < boxes.length; i++) {
        const b = boxes[i];
        if (b.circle) {
          const d = Math.hypot(x - b.x, y - b.y);
          if (d < b.r) col = d > b.r - 1.1 ? INK : b.color;
        } else if (inPoly(x, y, b.pts)) {
          const d = distPoly(x, y, b.pts);
          col = d < 1.05 ? INK : b.color;
        }
      }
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

export function matterSandboxIcon() {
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
