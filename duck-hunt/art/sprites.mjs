/* Draws this port's own pictures: two ducks, an otter, a willow and the pond's bank. Every picture is a small SVG below; a browser
 * paints them into one sheet, ../vendor/sprites.png, with ../vendor/sprites.json beside it. The names and the sizes are the game's.
 *   PW=/path/to/playwright node art/sprites.mjs   then   node pack.mjs */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), { chromium } = createRequire(import.meta.url)(process.env.PW || 'playwright');
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const F = {}, put = (name, w, h, svg) => { F[name + '.png'] = { w, h, svg }; };

// ---- ducks: flying to the right, about (37,37). wing -1 = up, 0 = out, 1 = down
const COAT = { black: { body: '#2C6E8F', wing: '#1E4C66', tip: '#8FD0E6', head: '#17394D', ring: '#F6F1DE', belly: '#D8E9EE' }, red: { body: '#E2A13B', wing: '#B8702A', tip: '#FBE3A4', head: '#8C3F2B', ring: '#F6F1DE', belly: '#FBEBC8' } };
const wingShape = (c, up) => up < 0 ? `<path d="M26 38 C20 24 18 12 12 5 C26 8 40 20 44 38Z" fill="${c.wing}"/><path d="M12 5 C18 7 24 11 29 17 L20 19Z" fill="${c.tip}"/>` : up > 0 ? `<path d="M26 38 C22 50 18 60 13 67 C27 63 40 53 44 39Z" fill="${c.wing}"/><path d="M13 67 C19 65 25 61 30 56 L21 53Z" fill="${c.tip}"/>` : `<path d="M44 37 C34 31 20 31 6 36 C18 44 34 46 44 40Z" fill="${c.wing}"/><path d="M6 36 C11 34 16 33 21 33 L20 41 C15 40 10 38 6 36Z" fill="${c.tip}"/>`;
const duck = (c, up, eye) => `<path d="M18 40 L4 33 L7 41 L3 45 L17 46Z" fill="${c.wing}"/><path d="M14 41 C20 32 42 30 52 37 C50 48 28 54 14 44Z" fill="${c.body}"/><path d="M17 45 C28 52 44 49 51 40 C44 53 26 54 17 45Z" fill="${c.belly}"/>
<path d="M44 34 C49 31 52 29 55 27 L61 33 C57 38 52 42 47 43Z" fill="${c.head}"/><path d="M47 33 L52 42 L49 43 L44 35Z" fill="${c.ring}"/><circle cx="58" cy="28" r="7.5" fill="${c.head}"/><path d="M64 25 L73 28 L72 31 L64 31Z" fill="#F0842C"/><path d="M64 28.4 L72.6 29.4" stroke="#B4561A" stroke-width=".9"/>
${eye === 'x' ? '<path d="M57 25 l4 4 m0 -4 l-4 4" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>' : `<circle cx="59.5" cy="26.5" r="${eye === 'O' ? 3.6 : 2.4}" fill="#fff"/><circle cx="60" cy="26.6" r="1.2" fill="#101418"/>`}
<path d="M22 47 l-6 5 m3 -4 l-7 2" stroke="#F0842C" stroke-width="2.4" stroke-linecap="round"/>${wingShape(c, up)}`;
for (const [k, c] of Object.entries(COAT)) {
  [-1, 0, 1].forEach((up, i) => {
    put(`duck/${k}/right/${i}`, 75, 75, duck(c, up)); put(`duck/${k}/left/${i}`, 75, 75, `<g transform="translate(75 0) scale(-1 1)">${duck(c, up)}</g>`);
    put(`duck/${k}/top-right/${i}`, 75, 75, `<g transform="rotate(-48 37 38) translate(3.7 3.8) scale(.9)">${duck(c, up)}</g>`); put(`duck/${k}/top-left/${i}`, 75, 75, `<g transform="translate(75 0) scale(-1 1) rotate(-48 37 38) translate(3.7 3.8) scale(.9)">${duck(c, up)}</g>`);
    put(`duck/${k}/dead/${i}`, 75, k === 'red' ? 72 : 75, `<g transform="rotate(${[78, 95, 112][i]} 37 36) translate(5.5 5.4) scale(.85)">${duck(c, [-1, 0, -1][i], 'x')}</g>`);
  });
  const star = Array.from({ length: 9 }, (_, i) => { const a = i / 9 * 6.283; return `<path d="M${37 + 30 * Math.cos(a)} ${38 + 30 * Math.sin(a)} L${37 + 36 * Math.cos(a)} ${38 + 36 * Math.sin(a)}" stroke="#FFF6CF" stroke-width="3" stroke-linecap="round"/>`; }).join('');
  put(`duck/${k}/shot/0`, 75, 75, `${star}<g transform="rotate(-14 37 38) translate(7.4 7.6) scale(.8)">${duck(c, -1, 'O')}</g>`);
}

// ---- the otter
const O = { fur: '#7A4E33', dark: '#5B3824', light: '#E9CFA6', nose: '#2A1B14', scarf: '#D2483C' };
const side = (step, dip) => { const s = Math.sin(step / 5 * 6.283), leg = (x, k, col) => `<path d="M${x} 82 q${k * 5} 10 ${k * 9} 20" stroke="${col}" stroke-width="9" stroke-linecap="round" fill="none"/><path d="M${x + k * 9 - 1} 104 h8" stroke="${O.dark}" stroke-width="6" stroke-linecap="round"/>`;
  return `<path d="M30 ${78 + s} C16 ${76 - 3 * s} 10 ${88 - 4 * s} 4 ${80 - 6 * s} C8 ${98 - 4 * s} 22 96 36 90Z" fill="${O.dark}"/>${leg(38, -s, O.dark)}${leg(80, s, O.dark)}
<path d="M24 80 C28 58 56 58 72 62 C88 64 94 72 90 84 C80 96 38 98 28 92 C24 90 23 84 24 80Z" fill="${O.fur}"/><path d="M36 92 C52 97 76 95 88 86 C80 98 46 99 36 92Z" fill="${O.light}"/>${leg(34, s, O.fur)}${leg(76, -s, O.fur)}
<g transform="translate(0 ${dip}) rotate(${dip * 1.4} 86 66)"><path d="M76 66 C78 50 92 44 104 50 C114 54 120 64 119 69 C116 76 100 80 88 80 C78 78 75 74 76 66Z" fill="${O.fur}"/><circle cx="84" cy="52" r="5" fill="${O.dark}"/><path d="M100 66 C106 60 118 62 119 69 C116 76 102 79 96 77 C96 72 97 69 100 66Z" fill="${O.light}"/><ellipse cx="118.5" cy="65" rx="4" ry="3" fill="${O.nose}"/><circle cx="101" cy="59" r="2.4" fill="${O.nose}"/><circle cx="101.8" cy="58.2" r=".8" fill="#fff"/>
<path d="M106 71 l-11 -1 m11 4 l-10 3" stroke="#FFF4DD" stroke-width=".9"/><path d="M75 64 C78 72 84 79 92 81 L88 86 C79 83 72 76 71 67Z" fill="${O.scarf}"/></g>`; };
[0, 2, 5, 3, 1].forEach((dip, i) => put(`dog/sniff/${i}`, 125, 130, side(i, dip)));
const face = (x, y, look) => `<circle cx="${x - 17}" cy="${y - 14}" r="6" fill="${O.dark}"/><circle cx="${x + 17}" cy="${y - 14}" r="6" fill="${O.dark}"/><ellipse cx="${x}" cy="${y}" rx="23" ry="21" fill="${O.fur}"/><ellipse cx="${x}" cy="${y + 8}" rx="15" ry="11.5" fill="${O.light}"/><ellipse cx="${x}" cy="${y + 2}" rx="5.2" ry="3.8" fill="${O.nose}"/>
<path d="M${x - 9} ${y + 7} l-15 -3 m15 6 l-15 2 M${x + 9} ${y + 7} l15 -3 m-15 6 l15 2" stroke="#FFF4DD" stroke-width="1"/>` + (look === 'laugh' ? `<path d="M${x - 13} ${y - 5} q4.5 -5 9 0 M${x + 4} ${y - 5} q4.5 -5 9 0" stroke="${O.nose}" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M${x - 8} ${y + 8} h16 q-1 11 -8 11 q-7 0 -8 -11Z" fill="#7C2420"/><path d="M${x - 4} ${y + 16} q4 -4 8 0 q-4 4 -8 0Z" fill="#F08A80"/>`
  : `<circle cx="${x - 8.5}" cy="${y - 5}" r="3" fill="${O.nose}"/><circle cx="${x + 8.5}" cy="${y - 5}" r="3" fill="${O.nose}"/><circle cx="${x - 7.6}" cy="${y - 6}" r="1" fill="#fff"/><circle cx="${x + 9.4}" cy="${y - 6}" r="1" fill="#fff"/>` + (look === 'oh' ? `<ellipse cx="${x}" cy="${y + 12}" rx="3.6" ry="4.4" fill="#7C2420"/>` : `<path d="M${x - 7} ${y + 9} q3.5 5 7 0 q3.5 5 7 0" stroke="${O.nose}" stroke-width="2" fill="none" stroke-linecap="round"/>`));
const trunk = (x, y, h) => `<path d="M${x - 21} ${y + h} C${x - 25} ${y + 18} ${x - 16} ${y} ${x} ${y} C${x + 16} ${y} ${x + 25} ${y + 18} ${x + 21} ${y + h}Z" fill="${O.fur}"/><path d="M${x - 12} ${y + h} C${x - 15} ${y + 24} ${x - 9} ${y + 10} ${x} ${y + 10} C${x + 9} ${y + 10} ${x + 15} ${y + 24} ${x + 12} ${y + h}Z" fill="${O.light}"/>`;
const scarf = (x, y) => `<path d="M${x - 17} ${y} q17 11 34 0 l1 6 q-18 12 -36 0Z" fill="${O.scarf}"/><path d="M${x + 8} ${y + 7} l9 14 l-8 1 l-6 -12Z" fill="#B23A30"/>`;
const arm = (d) => `<path d="${d}" stroke="${O.fur}" stroke-width="10" stroke-linecap="round" fill="none"/>`;
put('dog/find/0', 125, 130, `<path d="M44 102 C28 108 18 100 12 88 C8 104 24 118 46 110Z" fill="${O.dark}"/>${trunk(62, 58, 50)}<path d="M50 108 h-10 M74 108 h10" stroke="${O.dark}" stroke-width="7" stroke-linecap="round"/>${arm('M46 72 Q36 82 44 90')}${arm('M79 72 Q94 66 98 52')}${face(62, 40, 'oh')}${scarf(62, 57)}<path d="M108 14 l-2 17 M105 38 v.5" stroke="#FFF6CF" stroke-width="5" stroke-linecap="round"/>`);
put('dog/jump/0', 125, 130, `<path d="M48 92 C34 104 26 104 18 98 C26 116 42 114 54 102Z" fill="${O.dark}"/>${trunk(62, 48, 48)}<path d="M50 94 Q42 104 48 112 M75 94 Q84 102 80 112" stroke="${O.dark}" stroke-width="9" stroke-linecap="round" fill="none"/>${arm('M46 62 Q30 50 30 34')}${arm('M78 62 Q94 50 94 34')}${face(62, 34, 'grin')}${scarf(62, 50)}`);
put('dog/jump/1', 125, 130, `<g transform="rotate(38 62 72) translate(8 12) scale(.86)"><path d="M46 88 C30 94 20 84 16 74 C10 92 28 106 50 98Z" fill="${O.dark}"/>${side(1, 0)}</g>`);
const pose = (y, look, extra) => `${extra.back || ''}${trunk(68, 60 + y, 60)}${face(68, 44 + y, look)}${scarf(68, 61 + y)}${extra.front || ''}`;
const held = (x, y, k, flip) => `<g transform="translate(${x} ${y}) scale(${flip ? -.62 : .62} .62) rotate(-62 37 37)">${duck(COAT[k], 1, 'x')}</g>`;
put('dog/laugh/0', 137, 113, pose(0, 'laugh', { front: arm('M50 76 Q42 92 58 95') + arm('M86 76 Q94 92 78 95') }));
put('dog/laugh/1', 135, 113, pose(4, 'laugh', { front: arm('M50 82 Q40 94 56 101') + arm('M86 82 Q96 94 80 101') }));
put('dog/single/0', 137, 113, pose(2, 'grin', { back: held(86, 6, 'black'), front: arm('M86 78 Q104 74 107 56') + arm('M50 78 Q38 88 46 98') }));
put('dog/double/0', 137, 113, pose(2, 'grin', { back: held(86, 6, 'black') + held(51, 6, 'red', true), front: arm('M86 78 Q104 74 107 56') + arm('M50 78 Q32 74 29 56') }));

// ---- the counters
put('hud/bullet/0', 10, 15, '<rect x="2" y="5" width="6" height="9" rx="1.2" fill="#F0B94A"/><path d="M2 6 Q2 1 5 1 Q8 1 8 6Z" fill="#D2483C"/><rect x="2" y="11.6" width="6" height="1.4" fill="#A9731F"/>');
for (const [n, c] of [['live', '#F4F7F5'], ['dead', '#E4573F']]) put(`hud/score-${n}/0`, 20, 20, `<path d="M2 11 Q6 13 9 9 Q9 3 13.5 3 Q17 3 17 6.4 L19.4 8 L16.6 9 Q17 17 9 17 Q3 17 2 11Z" fill="${c}"/><circle cx="14" cy="6.2" r="1.1" fill="#1D2B30"/>`);

// ---- the bank: sedge and cattails in front of the sky, a meadow, a sandy path, the water's edge
const W = 800, bank = []; const blade = (x, y, h, lean, c) => `<path d="M${x - 2} ${y} Q${x + lean * .3} ${y - h * .6} ${x + lean} ${y - h} Q${x + lean * .5 + 2} ${y - h * .5} ${x + 2.4} ${y}Z" fill="${c}"/>`;
for (const [cx, r] of [[36, 34], [640, 30], [690, 22]]) bank.push(`<path d="M${cx - r * 1.5} 60 q-4 -${r * .7} ${r * .7} -${r * .8} q${r * .3} -${r * .7} ${r} -${r * .45} q${r * .8} -${r * .1} ${r * .8} ${r * .6} q${r * .6} ${r * .1} ${r * .5} ${r * .65}Z" fill="#3E8E5A"/><path d="M${cx - r} 52 q4 -${r * .5} ${r * .6} -${r * .5} q${r * .4} -${r * .4} ${r * .8} -${r * .1}" stroke="#6DBE79" stroke-width="4" fill="none" stroke-linecap="round"/>`);
for (let x = 0; x <= W; x += 5) bank.push(blade(x, 66, 12 + 16 * rnd(), 8 * rnd() - 4, rnd() < .5 ? '#3F9A56' : '#57B35F'));
for (const x of [250, 262, 276, 540, 556, 768, 782]) { const h = 34 + 18 * rnd(); bank.push(`<path d="M${x} 66 V${62 - h}" stroke="#4C7F3C" stroke-width="2.4"/><rect x="${x - 3.4}" y="${50 - h}" width="6.8" height="17" rx="3.4" fill="#7B4A2C"/>`); }
bank.push(`<rect y="60" width="${W}" height="122" fill="#63BD62"/><path d="M0 84 Q200 70 400 86 T800 80 V182 H0Z" fill="#53AB57"/>`);
for (let i = 0; i < 90; i++) { const x = W * rnd(), y = 72 + 40 * rnd(); bank.push(blade(x, y, 7 + 5 * rnd(), 5 * rnd() - 2.5, rnd() < .5 ? '#7FD077' : '#3F9A56')); }
for (let i = 0; i < 16; i++) { const x = W * rnd(), y = 76 + 34 * rnd(), c = ['#FFF3C4', '#F7B9C4', '#FFFFFF'][i % 3]; bank.push(`<circle cx="${x}" cy="${y}" r="2.6" fill="${c}"/><circle cx="${x}" cy="${y}" r="1" fill="#E9A23B"/>`); }
bank.push(`<path d="M0 116 Q120 108 260 115 T540 113 T800 117 V182 H0Z" fill="#A98455"/><path d="M0 130 Q150 122 300 131 T600 128 T800 132 V182 H0Z" fill="#8C6A43"/><path d="M0 166 Q130 160 280 167 T560 164 T800 168 V182 H0Z" fill="#2B6C86"/><path d="M0 169 Q130 163 280 170 T560 167 T800 171" stroke="#CDEBF0" stroke-width="2" fill="none"/>`);
for (let i = 0; i < 12; i++) { const x = W * rnd(), y = 175 + 4 * rnd(), l = 14 + 26 * rnd(); bank.push(`<path d="M${x} ${y} q${l / 4} -2 ${l / 2} 0 t${l / 2} 0" stroke="#4A93AB" stroke-width="1.6" fill="none" stroke-linecap="round"/>`); }
for (let i = 0; i < 24; i++) bank.push(`<ellipse cx="${W * rnd()}" cy="${121 + 38 * rnd()}" rx="${1.5 + 2 * rnd()}" ry="1.2" fill="#6F5233"/>`);
for (const [x, y] of [[90, 176], [118, 179], [716, 177]]) bank.push(`<ellipse cx="${x}" cy="${y}" rx="13" ry="3.4" fill="#4FA65C"/><path d="M${x} ${y} l13 -2 v4Z" fill="#2B6C86"/>`);
put('scene/back/0', 800, 600, `<g transform="translate(0 418)">${bank.join('')}</g>`);
// a willow: a leaning trunk and hanging strands
const tree = [`<path d="M78 260 C84 214 70 176 84 128 C88 106 96 96 104 86 L114 92 C102 112 102 134 104 160 C107 200 108 232 118 260Z" fill="#7C5A3F"/><path d="M90 150 C80 124 62 110 48 100 M103 140 C116 116 130 106 140 98" stroke="#7C5A3F" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M92 250 C96 214 88 176 96 138" stroke="#5E422D" stroke-width="3" fill="none"/>`];
for (const [x, y, r, c] of [[86, 58, 46, '#4C9C57'], [48, 76, 36, '#4C9C57'], [128, 74, 36, '#4C9C57'], [82, 44, 34, '#62B565'], [44, 66, 24, '#62B565'], [126, 62, 24, '#62B565'], [78, 32, 18, '#86CE7D']]) tree.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`);
for (let i = 0; i < 34; i++) { const x = 10 + 153 * (i + rnd()) / 34, e = Math.abs(x - 86) / 78, y = 84 + 8 * rnd() - 20 * e * e, h = 44 + 48 * rnd() + 24 * e; tree.push(`<path d="M${x} ${y} q${(x - 86) * .06 + 2} ${h * .5} ${(x - 86) * .03} ${h}" stroke="${rnd() < .5 ? '#4C9C57' : '#6BBB69'}" stroke-width="4.6" fill="none" stroke-linecap="round"/>`); }
put('scene/tree/0', 173, 260, tree.join(''));

// ---- the sheet: shelves, two pixels apart; the bank is cut to its own height
const SW = 1024; let x = 2, y = 2, shelf = 0; const out = {}, svgs = [];
for (const [n, f] of Object.entries(F).sort((a, b) => b[1].h - a[1].h)) { const top = n.startsWith('scene/back') ? 360 : 0, h = f.h - top; if (x + f.w + 2 > SW) { x = 2; y += shelf + 2; shelf = 0; }
  out[n] = { frame: { x, y, w: f.w, h }, rotated: false, trimmed: !!top, spriteSourceSize: { x: 0, y: top, w: f.w, h }, sourceSize: { w: f.w, h: f.h } };
  svgs.push(`<svg style="position:absolute;left:${x}px;top:${y}px" width="${f.w}" height="${h}" viewBox="0 ${top} ${f.w} ${h}">${f.svg}</svg>`); x += f.w + 2; shelf = Math.max(shelf, h); }
const SH = y + shelf + 2, b = await chromium.launch(), page = await b.newPage({ viewport: { width: SW, height: SH } });
await page.setContent(`<body style="margin:0;background:transparent">${svgs.join('')}</body>`);
await page.screenshot({ path: join(here, '..', 'vendor', 'sprites.png'), omitBackground: true }); await b.close();
writeFileSync(join(here, '..', 'vendor', 'sprites.json'), JSON.stringify({ frames: out, meta: { app: 'art/sprites.mjs', version: '1.0', image: 'sprites.png', format: 'RGBA8888', size: { w: SW, h: SH }, scale: '1' } }));
console.log(Object.keys(out).length, 'pictures', SW + 'x' + SH);
