// round.js: what is kept, what is handed back, and what must never be.
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = fs.readFileSync(path.join(__dirname, 'round.js'), 'utf8');
let bad = 0; const check = (n, ok, x) => { console.log((ok ? 'PASS' : 'FAIL') + ' — ' + n + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) bad++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// One tab of one person. store outlives it (the owner, or a friend on a page that keeps it) or not.
function tab(store, o = {}) {
  const on = {}, writes = [];
  const doc = { visibilityState: 'visible', addEventListener: (t, f) => { on['doc:' + t] = f; } };
  const db = { get: async () => { await wait(o.slow || 0); if (o.fail) throw new Error('host offline'); return store.get('round'); }, put: async (r) => { writes.push(r); store.set(r.id, JSON.parse(JSON.stringify(r))); }, delete: async (i) => { writes.push(null); store.delete(i); } };
  const w = { document: doc, addEventListener: (t, f) => { on[t] = f; }, gifos: o.none ? undefined : { db: (n) => { if (n !== 'round') throw new Error(n); return db; } } };
  vm.runInNewContext(SRC, { window: w, Promise, Date: o.Date || Date, JSON, String, setTimeout, clearTimeout });
  return { R: w.GifosRound, writes, leave: () => on.pagehide(), hide: () => { doc.visibilityState = 'hidden'; on['doc:visibilitychange'](); } };
}
// copy.js: says "copied" only when the text is on the clipboard.
const COPY = fs.readFileSync(path.join(__dirname, 'copy.js'), 'utf8');
function page(o) {
  const l = {}, clip = { v: null }, body = { n: 0, appendChild() { this.n++; } };
  const ta = { style: {}, focus() {}, select() {}, setSelectionRange() {}, remove() { body.n--; } };
  const d = { body, activeElement: null, querySelector: () => null, createElement: () => ta, addEventListener: (t, f) => { l[t] = f; }, removeEventListener: (t) => { delete l[t]; },
    execCommand: () => { if (o.exec === 'throws') throw new Error('no'); if (o.exec === 'fires') l.copy({ clipboardData: { setData: (t, v) => { clip.v = v; } }, preventDefault() {}, stopImmediatePropagation() {} }); return o.exec !== 'no'; } };
  const w = { document: d, navigator: o.api ? { clipboard: { writeText: (t) => o.api === 'ok' ? (clip.v = t, Promise.resolve()) : Promise.reject(new Error('refused')) } } : {} };
  vm.runInNewContext(COPY, { window: w, Promise, String }); return { copy: w.GifosCopy, clip, left: () => body.n + Object.keys(l).length };
}
// leader.js: everybody names the same row, whoever's id is lower.
const LW = {}; vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'leader.js'), 'utf8'), { window: LW }); const LD = LW.GifosLeader;
for (const [own, friend] of [['a', 'b'], ['b', 'a']]) {
  const rows = [{ id: friend, host: LD.mark(false) }, { id: own, host: LD.mark(true) }];
  check('leader: owner ' + own + ', friend ' + friend + ': both name the owner', LD.pick(rows, own, true).id === own && LD.pick(rows, friend, false).id === own);
}
check('leader: nobody marked (rows of an older version): the lowest id; no rows: null', LD.pick([{ id: 'c' }, { id: 'b' }], 'c', false).id === 'b' && LD.pick([], 'c', true) === null);
(async () => {
  let c = page({ exec: 'fires', api: 'refused' }); check('copy: works where only the old way is allowed', await c.copy('a\nb') === true && c.clip.v === 'a\nb' && c.left() === 0, c.clip);
  c = page({ exec: 'silent', api: 'refused' }); check('copy: "true" without the text having gone is not a copy', await c.copy('x') === false && c.left() === 0);
  c = page({ exec: 'throws', api: 'ok' }); check('copy: else the new way', await c.copy('x') === true && c.clip.v === 'x' && c.left() === 0);
  c = page({ exec: 'no' }); check('copy: neither: false, never an error', await c.copy('x') === false); check('copy: nothing to copy: false', await c.copy('') === false);
  let s = new Map(), a = tab(s);
  check('nothing kept: null', await a.R.take('g1') === null);
  a.R.keep('g1', { n: 1 }); a.R.keep('g1', { n: 2 }); a.R.keep('g1', { n: 3 }); await wait(300);
  check('quick moves are one write, the last one', a.writes.length === 1 && a.writes[0].state.n === 3, a.writes);
  let b = tab(s); check('after a reload the same game comes back', (await b.R.take('g1') || {}).n === 3);
  check('only once', await b.R.take('g1') === null);
  check('another game never gets it', await tab(s).R.take('g2') === null);
  b = tab(s, { slow: 40 }); b.R.keep('g1', { n: 0 });
  check('a fresh start written before the answer does not wipe it', (await b.R.take('g1') || {}).n === 3);
  a = tab(s); a.R.keep('g1', { n: 9 }); await wait(0); a.leave(); await wait(5);
  check('a move made just before the page goes is kept', s.get('round').state.n === 9, s.get('round'));
  const st = { cards: [1] }; a.R.keep('g1', st); st.cards.push(2); await wait(300);
  check('what is kept is the state of that moment', s.get('round').state.cards.length === 1);
  a.R.keep('g1', null); await wait(300); check('nothing to keep any more: the row goes', !s.has('round'));
  a.leave(); await wait(5); check('and leaving does not write it back', !s.has('round'));
  s.set('round', { id: 'round', mark: 'r1', state: { n: 5 }, at: Date.now() - 3700000 });
  check('yesterday\'s round 1 is not today\'s', await tab(s).R.take('r1') === null);
  check('no answer from the store: null, no error', await tab(new Map([['round', { mark: 'g1', state: 1, at: Date.now() }]]), { fail: true }).R.take('g1') === null);
  const n = tab(new Map(), { none: true }); n.R.keep('g1', { n: 1 }); check('no GifOS around it: null, no error', await n.R.take('g1') === null);
  console.log(bad ? bad + ' FAILED' : 'all pass'); process.exit(bad ? 1 : 0);
})();
