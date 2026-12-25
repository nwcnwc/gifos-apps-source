// Noise Department, the Record button: app.js on a page that is only pretended (no browser), with a table of three simulated
// copies (party-kit's simulator). A recording request that nobody answers must not hold the button for good.
globalThis.window = globalThis;
const Party = require('../party-kit/node.js');
for (const f of ['briefs', 'game', 'sound', 'secret', 'together', 'pictures']) require('./' + f + '.js');
const ND = globalThis.NoiseDept, A = ND.sound;
let pass = 0, fail = 0;
function ok(cond, what, detail) {
  if (cond) { pass++; console.log('PASS ' + what); } else { fail++; console.log('FAIL ' + what + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')); }
}
let strips = {};
const els = {}, clicks = [], loops = [], asked = [];
const el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', hidden: false, disabled: false, style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, scrollHeight: 0, clientHeight: 0, setAttribute() {}, getAttribute: () => null, addEventListener(t, f) { if (t === 'click') clicks.push(f); }, appendChild() {}, querySelector: () => null, querySelectorAll: () => [] });
const sim = Party.sim(ND.game, ['a', 'b', 'c'], { side: ['clip', 'beat'] }), others = {};
globalThis.document = { getElementById: el, querySelector: (q) => el(q), querySelectorAll: () => [], createElement: () => el('new'), documentElement: el('html'), body: el('body'), addEventListener() {} };
globalThis.addEventListener = () => {}; globalThis.requestAnimationFrame = () => 0;
globalThis.setInterval = (f) => { loops.push(f); return 0; };
Object.defineProperty(globalThis, 'performance', { value: { now: () => sim.t }, configurable: true, writable: true });
globalThis.gifos = { recordAudio: () => new Promise((yes, no) => asked.push({ yes, no })) };
Party.t = (k) => k; Party.lang = () => 'en'; Party.applyI18n = () => {}; Party.reduced = () => true; Party.confetti = () => {}; Party.sound = { play() {} };
Party.ui = { esc: (s) => String(s), toast() {}, sheet() {}, closeSheet() {}, strip(o) { strips = o; }, chips() {}, ring: () => ({ set() {} }), seatButton: () => () => {}, muteButton() {} };
let paint = null;
Party.start = (o) => {
  const tb = sim.p('a'), h = { ok: true, table: tb, watch() {}, sit() {}, sharerLine: () => '', msLeft: () => tb.msLeft() };
  for (const f of ['view', 'send', 'put', 'del', 'get', 'list', 'trust']) h[f] = (...x) => tb[f](...x);
  tb.onChange = () => { paint = o.onChange; }; return h;
};
require('./app.js');
A.take = (x) => Promise.resolve(x);      // what decodes a recording is a browser's
const real = setTimeout, rest = () => new Promise((r) => real(r, 0));
const run = async (ms) => {
  for (let end = sim.t + ms; sim.t < end;) {
    sim.run(250, 50); if (paint) { const f = paint; paint = null; f(); } loops.forEach((f) => f());
    for (const id of ['b', 'c']) (others[id] || (others[id] = new ND.Keeper(sim.p(id)))).step();
    await rest();
  }
};
const until = async (f, ms) => { for (let i = 0; i < (ms || 60000) / 250 && !f(); i++) await run(250); return f(); };
const tap = (id) => clicks[0]({ target: { closest: () => ({ id, disabled: false, hasAttribute: () => false, classList: { contains: () => false } }) } });
const button = () => { const m = /<button[^>]*id="recBtn"[^>]*>/.exec(el('desk').innerHTML); return !m ? 'none' : / disabled/.test(m[0]) ? 'waits' : 'free'; };
const phase = (p, g) => () => { const b = sim.board('a'); return b && b.phase === p && b.gid === g; };
const clip = { a: A.encode(A.prepare([new Float32Array(8000).map((x, i) => 0.5 * Math.sin(i / 5))], 16000)), ms: 400 };
(async () => {
  await run(3000); sim.p('b').send({ t: 'start' }); await until(phase('make', 1)); await run(1000);
  ok(button() === 'free', 'recording: the button can be tapped', button());
  tap('recBtn'); await run(500); ok(asked.length === 1 && button() === 'waits', 'asked: the button waits', button());
  await run(15000); ok(button() === 'waits', 'a permission question may take a while', button());
  await run(6000); ok(button() === 'free', 'no answer after 20 s: the button is free again', button());
  tap('recBtn'); await run(500); if (asked[1]) asked[1].no(new Error('A capture is already open.')); await run(500);
  ok(button() === 'free' && /mic\.none/.test(el('micErr').textContent), 'a second try that is refused is said, and does not hold the button', [button(), el('micErr').textContent]);
  asked[0].yes({ bytes: clip }); await run(500);
  ok(/id="handBtn"/.test(el('desk').innerHTML) && !el('micErr').textContent, 'the first answer comes after all: the take counts, the error is gone', el('micErr').textContent);
  tap('recBtn'); await run(500); const open = asked[asked.length - 1];
  tap('passBtn'); await run(500); others.b.pass(); others.c.pass();
  ok(await until(phase('over', 1)), 'with a request still open the player just guesses, and the game goes on');
  sim.p('b').send({ t: 'start' }); await until(phase('make', 2)); await run(1000);
  ok(button() === 'free', 'the next game: the open request from the last one does not hold the button', button());
  open.yes({ bytes: clip }); await run(500);
  ok(!/id="handBtn"/.test(el('desk').innerHTML), 'and its late answer is not taken for this game\'s noise');
  tap('recBtn'); await run(500); asked[asked.length - 1].yes({ bytes: clip }); await run(500);
  ok(/id="handBtn"/.test(el('desk').innerHTML), 'a new recording is');
  const hid = el('alarm').hidden && !/strip\.(late|doubt)/.test(strips.todo); ND.Keeper.prototype.counts = () => ({ k: 'guess', by: 'b' }); await run(1000);
  ok(hid === true && el('alarm').hidden === false && el('alarm').textContent === 'late.guess', 'something this player sent does not count: the screen says so', [hid, el('alarm').hidden, el('alarm').textContent]);
  ok(/^strip\.late /.test(strips.todo), 'and the strip on a phone says it in short, before what to do now', strips.todo);
  ND.Keeper.prototype.seals = function () { this.broken = 'b'; }; await run(1000);
  ok(el('alarm').textContent === 'warn.sealed' && /^strip\.doubt /.test(strips.todo), 'a warning about the scores goes first, on both', [el('alarm').textContent, strips.todo]);
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FAIL the page test broke :: ' + (e && e.stack || e)); process.exit(1); });
