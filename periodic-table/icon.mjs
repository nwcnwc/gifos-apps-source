// Procedural icon: the table silhouette, Au flashing gold.
// A table, not a flask. Pure Node, super-sample.
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 10;

const CARD = [16, 16, 24];
const FG = [26, 20, 32];
const ALK = [232, 180, 255];
const AE = [184, 194, 255];
const TR = [157, 232, 184];
const PTM = [158, 234, 240];
const MET = [239, 224, 138];
const NM = [255, 163, 224];
const HL = [158, 231, 255];
const NG = [255, 176, 187];
const LA = [243, 224, 138];
const AC = [255, 192, 120];
const AU = [232, 180, 60];
const AU2 = [255, 244, 180];

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD, FG, ALK, AE, TR, PTM, MET, NM, HL, NG, LA, AC, AU, AU2, [242, 242, 246]]) {
    pal.push(b.map(Math.round));
    pal.push(mix(b, [255, 255, 255], 0.25).map(Math.round));
    pal.push(mix(b, [0, 0, 0], 0.3).map(Math.round));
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
  const dx = x - cx, dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

const GLYPHS = {
  A: [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  C: [0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110],
  E: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  F: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000],
  G: [0b01110, 0b10001, 0b10000, 0b10111, 0b10001, 0b10001, 0b01110],
  H: [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  N: [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
  O: [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  U: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  L: [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  D: [0b11110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b11110],
  I: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b11111],
  M: [0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001],
  R: [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  S: [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  T: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  B: [0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110],
  P: [0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000],
  K: [0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001],
  V: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b00100],
  Y: [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
  W: [0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b11011, 0b10001],
  ' ': [0, 0, 0, 0, 0, 0, 0],
  '.': [0, 0, 0, 0, 0, 0b00100, 0b00100],
  '-': [0, 0, 0, 0b11111, 0, 0, 0],
  '0': [0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110],
  '1': [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  '2': [0b01110, 0b10001, 0b00001, 0b00110, 0b01000, 0b10000, 0b11111],
  '6': [0b01110, 0b10000, 0b10000, 0b11110, 0b10001, 0b10001, 0b01110],
  '7': [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000],
  '9': [0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00001, 0b01110],
};

function stampGlyph(rgba, x0, y0, ch, s, col, a) {
  const gph = GLYPHS[ch];
  if (!gph) return;
  for (let row = 0; row < 7; row++) for (let colb = 0; colb < 5; colb++) {
    if (!(gph[row] & (1 << (4 - colb)))) continue;
    for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) {
      const x = ((x0 + colb * s + dx) * SS) | 0;
      const y = ((y0 + row * s + dy) * SS) | 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const px = x + sx, py = y + sy;
        if (px < 0 || py < 0 || px >= RW || py >= RW) continue;
        const o = (py * RW + px) * 4;
        rgba[o] = col[0]; rgba[o + 1] = col[1]; rgba[o + 2] = col[2]; rgba[o + 3] = a;
      }
    }
  }
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const m = 6, rad = 16;
  const t = f / (FRAMES - 1);
  const pulse = 0.35 + 0.65 * Math.sin(t * Math.PI);
  const cell = 5.2, gap = 0.85;
  const tableW = 18 * cell + 17 * gap;
  const tableH = 9 * cell + 8 * gap;
  const bx = (OUT - tableW) / 2;
  const by = (OUT - tableH) / 2 + 2;
  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = px / SS, y = py / SS;
    const o = (py * RW + px) * 4;
    if (inCard(x, y, m, rad)) {
      rgba[o] = CARD[0]; rgba[o + 1] = CARD[1]; rgba[o + 2] = CARD[2]; rgba[o + 3] = 1;
    }
  }
  for (let z = 1; z <= 118; z++) {
    const p = cellOf(z);
    const x0 = bx + p.c * (cell + gap);
    const y0 = by + p.r * (cell + gap);
    const cat = catOf(z);
    const col = CATCOL[cat] || [80, 80, 90];
    const flash = z === 79;
    const bg = flash ? mix(AU, AU2, pulse) : col;
    for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
      const x = px / SS, y = py / SS;
      if (x < x0 || x >= x0 + cell || y < y0 || y >= y0 + cell) continue;
      const o = (py * RW + px) * 4;
      let c = bg;
      if (flash) {
        const d = Math.hypot(x - (x0 + cell / 2), y - (y0 + cell / 2));
        if (d < cell * 0.9) c = mix(AU, [255, 255, 255], pulse * 0.55);
      }
      rgba[o] = c[0]; rgba[o + 1] = c[1]; rgba[o + 2] = c[2]; rgba[o + 3] = 1;
    }
  }
  // tiny Au mark so the flash reads as Gold, not a random spark
  stampGlyph(rgba, 54, 108, 'A', 2, mix(AU2, [255, 255, 255], pulse), 1);
  stampGlyph(rgba, 66, 108, 'U', 2, mix(AU2, [255, 255, 255], pulse), 1);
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

export function periodicTableIcon() {
  const pal = buildPalette();
  const frames = [];
  for (let f = 0; f < FRAMES; f++) frames.push(frameIndices(pal, f));
  const CT = 64;
  const flat = new Array(CT * 3).fill(0);
  for (let i = 0; i < pal.length && i < CT; i++) {
    flat[i * 3] = pal[i][0] | 0; flat[i * 3 + 1] = pal[i][1] | 0; flat[i * 3 + 2] = pal[i][2] | 0;
  }
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 6, frames, delayCs: 12, transparentIndex: 0 };
}

import { deflateSync } from 'node:zlib';

const ALL = {
  ...GLYPHS,
  B: GLYPHS.B, P: GLYPHS.P, K: GLYPHS.K, V: GLYPHS.V, Y: GLYPHS.Y, W: GLYPHS.W,
  Q: [0b01110, 0b10001, 0b10001, 0b10001, 0b10101, 0b10010, 0b01101],
  X: [0b10001, 0b10001, 0b01010, 0b00100, 0b01010, 0b10001, 0b10001],
  J: [0b00111, 0b00010, 0b00010, 0b00010, 0b00010, 0b10010, 0b01100],
  Z: [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b10000, 0b11111],
  '3': [0b11110, 0b00001, 0b00001, 0b01110, 0b00001, 0b00001, 0b11110],
  '4': [0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010],
  '5': [0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110],
  '8': [0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110],
};

function catOf(z) {
  if (z >= 57 && z <= 71) return 'lanthanide';
  if (z >= 89 && z <= 103) return 'actinide';
  const alkali = { 3: 1, 11: 1, 19: 1, 37: 1, 55: 1, 87: 1 };
  const ae = { 4: 1, 12: 1, 20: 1, 38: 1, 56: 1, 88: 1 };
  const noble = { 2: 1, 10: 1, 18: 1, 36: 1, 54: 1, 86: 1, 118: 1 };
  const halogen = { 9: 1, 17: 1, 35: 1, 53: 1, 85: 1, 117: 1 };
  const metalloid = { 5: 1, 14: 1, 32: 1, 33: 1, 51: 1, 52: 1, 84: 1 };
  const nonmetal = { 1: 1, 6: 1, 7: 1, 8: 1, 15: 1, 16: 1, 34: 1 };
  if (alkali[z]) return 'alkali';
  if (ae[z]) return 'alkaline-earth';
  if (noble[z]) return 'noble';
  if (halogen[z]) return 'halogen';
  if (metalloid[z]) return 'metalloid';
  if (nonmetal[z]) return 'nonmetal';
  function groupOf(n) {
    if (n === 1) return 1;
    if (n === 2) return 18;
    if (n >= 3 && n <= 4) return n - 2;
    if (n >= 5 && n <= 10) return n + 8;
    if (n >= 11 && n <= 12) return n - 10;
    if (n >= 13 && n <= 18) return n;
    if (n >= 19 && n <= 36) return n - 18;
    if (n >= 37 && n <= 54) return n - 36;
    if (n === 55 || n === 56) return n - 54;
    if (n >= 57 && n <= 71) return 0;
    if (n >= 72 && n <= 86) return n - 68;
    if (n === 87 || n === 88) return n - 86;
    if (n >= 89 && n <= 103) return 0;
    if (n >= 104 && n <= 118) return n - 100;
    return 0;
  }
  const g = groupOf(z);
  if (g >= 3 && g <= 12) return 'transition';
  return 'post-transition';
}
function groupOf(z) {
  if (z === 1) return 1;
  if (z === 2) return 18;
  if (z >= 3 && z <= 4) return z - 2;
  if (z >= 5 && z <= 10) return z + 8;
  if (z >= 11 && z <= 12) return z - 10;
  if (z >= 13 && z <= 18) return z;
  if (z >= 19 && z <= 36) return z - 18;
  if (z >= 37 && z <= 54) return z - 36;
  if (z === 55 || z === 56) return z - 54;
  if (z >= 57 && z <= 71) return 0;
  if (z >= 72 && z <= 86) return z - 68;
  if (z === 87 || z === 88) return z - 86;
  if (z >= 89 && z <= 103) return 0;
  if (z >= 104 && z <= 118) return z - 100;
  return 0;
}
function cellOf(z) {
  if (z >= 57 && z <= 71) return { r: 7, c: (z - 57) + 2 };
  if (z >= 89 && z <= 103) return { r: 8, c: (z - 89) + 2 };
  const g = groupOf(z);
  const period = z <= 2 ? 1 : z <= 10 ? 2 : z <= 18 ? 3 : z <= 36 ? 4 : z <= 54 ? 5 : z <= 86 ? 6 : 7;
  return { r: period - 1, c: g - 1 };
}

const CATCOL = {
  alkali: [232, 180, 255],
  'alkaline-earth': [184, 194, 255],
  transition: [157, 232, 184],
  'post-transition': [158, 234, 240],
  metalloid: [239, 224, 138],
  nonmetal: [255, 163, 224],
  halogen: [158, 231, 255],
  noble: [255, 176, 187],
  lanthanide: [243, 224, 138],
  actinide: [255, 192, 120],
};

const SYMS = {
  1:'H',2:'HE',3:'LI',4:'BE',5:'B',6:'C',7:'N',8:'O',9:'F',10:'NE',
  11:'NA',12:'MG',13:'AL',14:'SI',15:'P',16:'S',17:'CL',18:'AR',
  19:'K',20:'CA',21:'SC',22:'TI',23:'V',24:'CR',25:'MN',26:'FE',27:'CO',28:'NI',29:'CU',30:'ZN',
  31:'GA',32:'GE',33:'AS',34:'SE',35:'BR',36:'KR',
  37:'RB',38:'SR',39:'Y',40:'ZR',41:'NB',42:'MO',43:'TC',44:'RU',45:'RH',46:'PD',47:'AG',48:'CD',
  49:'IN',50:'SN',51:'SB',52:'TE',53:'I',54:'XE',
  55:'CS',56:'BA',57:'LA',58:'CE',59:'PR',60:'ND',61:'PM',62:'SM',63:'EU',64:'GD',65:'TB',66:'DY',
  67:'HO',68:'ER',69:'TM',70:'YB',71:'LU',72:'HF',73:'TA',74:'W',75:'RE',76:'OS',77:'IR',78:'PT',
  79:'AU',80:'HG',81:'TL',82:'PB',83:'BI',84:'PO',85:'AT',86:'RN',
  87:'FR',88:'RA',89:'AC',90:'TH',91:'PA',92:'U',93:'NP',94:'PU',95:'AM',96:'CM',97:'BK',98:'CF',
  99:'ES',100:'FM',101:'MD',102:'NO',103:'LR',104:'RF',105:'DB',106:'SG',107:'BH',108:'HS',
  109:'MT',110:'DS',111:'RG',112:'CN',113:'NH',114:'FL',115:'MC',116:'LV',117:'TS',118:'OG'
};
