// AN AUTOSAVE IS QUIET.
//
// Every change used to end in gifos.save(), which hands the person a copy of
// the app to download: a question over the sheet at open and after each edit.
// This plays app.js with a stand-in workbook and checks that a change reaches
// this device's store, says so, and asks for nothing.
//
// Run:  node fortune-sheet/test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let failures = 0;
const check = (n, c, extra) => {
  console.log((c ? 'PASS' : 'FAIL') + ' — ' + n + (extra !== undefined && !c ? '  ' + JSON.stringify(extra) : ''));
  if (!c) failures++;
};
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };

function open(rows) {
  const S = { downloads: 0, props: null, timers: [] };
  const els = {};
  const make = () => ({ dataset: {}, classList: { add() {}, remove() {} }, addEventListener() {} });
  const box = {
    console, document: { getElementById: (id) => els[id] || (els[id] = make()) },
    setTimeout: (fn) => S.timers.push(fn), clearTimeout: (n) => { S.timers[n - 1] = null; },
    FortuneSheet: { Workbook: 'Workbook', React: { createElement: (type, props) => ({ type, props }) }, createRoot: () => ({ unmount() {}, render(el) { S.props = el.props; } }) },
    gifos: {
      db: () => ({ put: async (r) => { rows[r.id] = JSON.parse(JSON.stringify(r)); return r; }, get: async (id) => rows[id] || null }),
      save: () => { S.downloads++; return new Promise(() => {}); },
    },
  };
  box.window = box;
  vm.createContext(box);
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8'), box, { filename: 'app.js' });
  S.run = async () => { await settle(); for (let i = 0; i < S.timers.length; i++) { const fn = S.timers[i]; S.timers[i] = null; if (fn) fn(); } await settle(); };
  S.status = () => els.status.textContent;
  return S;
}

(async function main() {
  const rows = {};
  const a = open(rows); await a.run();
  check('opening asks for no download', !!a.props && a.downloads === 0, a.downloads);
  a.props.onChange([{ name: 'Sheet1', id: '0', data: [[null, { v: 1300, m: '1300' }]] }]); await a.run();
  const cell = rows.current && rows.current.sheets[0].celldata[0];
  check('a typed number reaches the store', !!cell && cell.r === 0 && cell.c === 1 && cell.v.v === 1300, rows.current);
  check('the bar says it is saved', a.status() === 'Saved on this device', a.status());
  check('an edit asks for no download', a.downloads === 0, a.downloads);
  const b = open(rows); await b.run();
  check('the number is there when the app opens again', !!b.props && b.props.data[0].celldata[0].v.v === 1300, b.props && b.props.data);
  console.log(failures ? '\n' + failures + ' failing' : '\nall pass');
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
