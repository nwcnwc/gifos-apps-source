// Procedural icon: a navy card holding a water grid. A shot falls onto a
// ship cell, lands, and the cell goes red with an X. The loop is the shot.
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 14;

const CARD = [14, 32, 52];
const CARD_D = [8, 20, 34];
const WATER = [37, 86, 123];
const CELL = [153, 194, 225];
const SHIP = [110, 124, 134];
const SHIP_H = [180, 190, 198];
const HIT = [246, 0, 24];
const HIT_H = [255, 180, 80];
const ORANGE = [255, 146, 0];

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD, CARD_D, WATER, CELL, SHIP, SHIP_H, HIT, HIT_H, ORANGE]) {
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

function nearDiag(lx, ly, size, thick) {
  // local 0..size in a cell; true if on either diagonal of an X
  const a = Math.abs(lx - ly);
  const b = Math.abs(lx - (size - ly));
  return a < thick || b < thick;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const n = 8, pad = 20, span = OUT - 2 * pad, step = span / n;
  const tRow = 4, tCol = 2; // ship cell the shot hits
  const tx = pad + (tCol + 0.5) * step;
  const ty = pad + (tRow + 0.5) * step;
  const fallN = 6;
  const falling = f < fallN;
  const u = Math.min(1, f / (fallN - 1));
  const ease = u * u;
  const shotY = 8 + (ty - 8) * ease;
  const shotX = tx + (1 - u) * 4;
  const shotR = falling ? 4.2 - u * 0.5 : 0;
  const hitAge = Math.max(0, f - fallN);
  const ringR = 4.5 + hitAge * 2.4;
  const ringA = Math.max(0, 1 - hitAge / 8);
  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = px / SS, y = py / SS;
    let col = null, a = 0;
    if (inCard(x, y, 8, 18)) {
      a = 1;
      col = mix(CARD, CARD_D, Math.max(0, Math.min(1, y / OUT)));
      if (x >= pad - 2 && x <= OUT - pad + 2 && y >= pad - 2 && y <= OUT - pad + 2) {
        col = WATER.slice();
        const cx = Math.floor((x - pad) / step), cy = Math.floor((y - pad) / step);
        const ix = pad + cx * step, iy = pad + cy * step;
        if (cx >= 0 && cy >= 0 && cx < n && cy < n) {
          const inset = 1.05;
          if (x > ix + inset && x < ix + step - inset && y > iy + inset && y < iy + step - inset) {
            col = CELL.slice();
            // ship: row 4, cols 1-4
            if (cy === 4 && cx >= 1 && cx <= 4) col = mix(SHIP_H, SHIP, 0.28 + 0.35 * ((x - ix) / step));
            // miss: (1,6) with a small x
            if (cx === 6 && cy === 1) {
              col = [244, 247, 250];
              const lx = x - ix, ly = y - iy;
              if (nearDiag(lx, ly, step, 0.9)) col = [30, 30, 36];
            }
            // the shot cell
            if (cx === tCol && cy === tRow) {
              if (!falling) {
                const flash = hitAge === 0 ? 1 : Math.max(0, 1 - hitAge / 3);
                col = mix(HIT_H, HIT, 1 - flash * 0.55);
                const lx = x - ix, ly = y - iy;
                if (nearDiag(lx, ly, step, 1.15)) col = mix([20, 8, 10], HIT, 0.15);
              }
            }
          }
        }
        if (!falling) {
          const dx = x - tx, dy = y - ty;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d > ringR && d < ringR + 2.2) {
            col = mix(col, mix(HIT, ORANGE, 0.5), ringA * (1 - (d - ringR) / 2.2));
          }
        }
      }
      if (falling && shotR > 0) {
        const dx = x - shotX, dy = y - shotY;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < shotR + 1.8) {
          const core = d < shotR;
          col = core ? mix(HIT_H, ORANGE, d / shotR) : mix(col, ORANGE, 1 - (d - shotR) / 1.8);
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

export function battleboatIcon() {
  const pal = buildPalette();
  const frames = [];
  for (let f = 0; f < FRAMES; f++) frames.push(frameIndices(pal, f));
  const CT = 64;
  const flat = new Array(CT * 3).fill(0);
  for (let i = 0; i < pal.length && i < CT; i++) {
    flat[i * 3] = pal[i][0] | 0; flat[i * 3 + 1] = pal[i][1] | 0; flat[i * 3 + 2] = pal[i][2] | 0;
  }
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 6, frames, delayCs: 8, transparentIndex: 0 };
}
