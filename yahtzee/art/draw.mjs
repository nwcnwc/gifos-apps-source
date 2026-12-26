// The deck and the table of Yahtzee, drawn for this app. node draw.mjs <out dir> writes SVGs; pack.py turns them into the files of this folder.
// letters.json holds the outlines of the A and the digits (Fredoka, under the OFL). Sizes and places are the ones vendor/Card.js reads.
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
const out = process.argv[2], f = (n) => +n.toFixed(2); mkdirSync(out, { recursive: true });
const save = (n, w, h, body, vw = w, vh = h) => writeFileSync(out + '/' + n + '.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${vw} ${vh}">${body}</svg>`);
const SUIT = {   // each in 100 x 100
  spade: 'M50 6 C56 20 92 38 90 62 C88 80 66 84 56 70 C57 82 61 90 68 95 H32 C39 90 43 82 44 70 C34 84 12 80 10 62 C8 38 44 20 50 6 Z',
  club: 'M50 6 A20 20 0 0 1 66 38 A20.5 20.5 0 1 1 57 71 C58 83 62 90 69 95 H31 C38 90 42 83 43 71 A20.5 20.5 0 1 1 34 38 A20 20 0 0 1 50 6 Z',
  heart: 'M50 94 C40 78 8 60 8 34 C8 8 42 4 50 28 C58 4 92 8 92 34 C92 60 60 78 50 94 Z',
  diamond: 'M50 4 C58 22 70 38 86 50 C70 62 58 78 50 96 C42 78 30 62 14 50 C30 38 42 22 50 4 Z',
  star: 'M50 6 L62 37 L95 39 L69 60 L78 92 L50 74 L22 92 L31 60 L5 39 L38 37 Z',
};
const BLACK = ['#2a3040', '#454e66'], RED = ['#d42f3c', '#f0626a'];
const pip = (d, [c, l], x) => `<g transform="translate(${x} 0)"><clipPath id="c${x}"><path d="${d}"/></clipPath><path d="${d}" fill="${c}"/><g clip-path="url(#c${x})"><path d="M-10 60 Q30 20 60 -10 L-10 -10 Z" fill="${l}" opacity=".55"/></g></g>`;
save('colors_small', 500, 100, pip(SUIT.spade, BLACK, 0) + pip(SUIT.club, BLACK, 100) + pip(SUIT.heart, RED, 200) + pip(SUIT.diamond, RED, 300) + pip(SUIT.star, RED, 400));
{ const L = JSON.parse(readFileSync(new URL('./letters.json', import.meta.url), 'utf8')), s = .033; save('numbers', 162, 54, [BLACK, RED].map(([c], r) => [...'A23456'].map((g, i) => `<path transform="translate(${f(i * 27 + 13.5 - L[g][0] * s / 2)} ${r * 27 + 24.6}) scale(${s} ${-s})" d="${L[g][1]}" fill="${c}"/>`).join('')).join('')); }
const paper = '<defs><linearGradient id="p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffdf6"/><stop offset=".55" stop-color="#fbf6e8"/><stop offset="1" stop-color="#e6dcc3"/></linearGradient></defs><rect width="200" height="280" fill="url(#p)"/>';
save('card', 200, 280, paper);
save('scores', 200, 280, paper + `<g fill="none" stroke="#b9ad90" stroke-width="3"><path transform="translate(35 75) scale(1.3)" d="${SUIT.spade}" stroke-width="2.6"/></g><g transform="translate(74 118) rotate(-10 26 26)"><rect width="52" height="52" rx="11" fill="#fffaf0" stroke="#b9ad90" stroke-width="3"/>` + [[14, 14], [38, 14], [26, 26], [14, 38], [38, 38]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#b9ad90"/>`).join('') + '</g>');
{ const die = (x, y, a, n) => { const P = { 2: [[14, 14], [38, 38]], 3: [[13, 13], [26, 26], [39, 39]], 5: [[14, 14], [38, 14], [26, 26], [14, 38], [38, 38]], 6: [[15, 12], [37, 12], [15, 26], [37, 26], [15, 40], [37, 40]] }[n]; return `<g transform="translate(${x} ${y}) rotate(${a}) scale(.84) translate(-26 -26)"><rect width="52" height="52" rx="12" fill="#fff6e2"/>` + P.map(([u, v]) => `<circle cx="${u}" cy="${v}" r="5" fill="#1f4f8f"/>`).join('') + '</g>'; };
  let tiles = ''; for (let r = 0; r < 14; r++) for (let c = 0; c < 9; c++) { const x = 24 + c * 19, y = 18 + r * 19, k = (r + c) % 2; tiles += k ? `<path d="M${x} ${y - 6} L${x + 6} ${y} L${x} ${y + 6} L${x - 6} ${y} Z" fill="#2f69b5"/>` : `<circle cx="${x}" cy="${y}" r="2.4" fill="#4d8ad6"/>`; }
  save('back', 200, 280, `<rect width="200" height="280" fill="#fffaf0"/><rect x="11" y="11" width="178" height="258" rx="9" fill="#1f4f8f"/><clipPath id="i"><rect x="17" y="17" width="166" height="246" rx="5"/></clipPath><g clip-path="url(#i)">${tiles}</g><rect x="17" y="17" width="166" height="246" rx="5" fill="none" stroke="#ffd166" stroke-width="2"/>`
    + `<circle cx="100" cy="140" r="59" fill="#1f4f8f" stroke="#ffd166" stroke-width="3"/><circle cx="100" cy="140" r="52" fill="none" stroke="#4d8ad6" stroke-width="1.6"/>` + die(80, 120, -14, 5) + die(121, 161, 8, 3)); }
