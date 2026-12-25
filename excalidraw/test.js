// AN AUTOSAVE IS QUIET.
//
// Every change used to end in gifos.save(), which hands the person a copy of
// the app to download: a question over the board at open and after each edit.
// This plays app.js with a stand-in editor and checks that a change reaches
// this device's store, says so, and asks for nothing.
//
// Run:  node excalidraw/test.js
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
  const S = { downloads: 0, props: null, shapes: [], timers: [] };
  const els = {}; S.els = els;
  const make = () => ({ on: {}, style: {}, dataset: {}, classList: { add() {}, remove() {} }, addEventListener(t, fn) { this.on[t] = fn; }, appendChild() {}, querySelectorAll: () => [], focus() {}, select() {} });
  const document = { body: make(), createElement: make, getElementById: (id) => els[id] || (els[id] = make()) };
  const api = { getSceneElements: () => S.shapes, getAppState: () => ({}), getFiles: () => ({}) };
  const box = {
    console, document,
    setTimeout: (fn) => S.timers.push(fn), clearTimeout: (n) => { S.timers[n - 1] = null; },
    ExcalidrawLib: {
      Excalidraw: 'Excalidraw', React: { createElement: (type, props) => ({ type, props }) },
      createRoot: () => ({ unmount() {}, render(el) { S.props = el.props; S.timers.push(() => { S.shapes = el.props.initialData.elements; el.props.excalidrawAPI(api); }); } }),
      serializeAsJSON: (elements) => JSON.stringify({ elements, appState: {}, files: {} }),
    },
    gifos: {
      db: () => ({ put: async (r) => { rows[r.id] = JSON.parse(JSON.stringify(r)); return r; }, get: async (id) => rows[id] || null, getAll: async () => Object.values(rows), delete: async (id) => { delete rows[id]; } }),
      save: () => { S.downloads++; return new Promise(() => {}); },
    },
  };
  box.window = box;
  vm.createContext(box);
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8'), box, { filename: 'app.js' });
  S.run = async () => { await settle(); for (let i = 0; i < S.timers.length; i++) { const fn = S.timers[i]; S.timers[i] = null; if (fn) fn(); } await settle(); };
  S.pill = () => els['g-pill'].textContent;
  return S;
}

(async function main() {
  const rows = {};
  const a = open(rows); await a.run();
  check('opening asks for no download', !!a.props && a.downloads === 0, a.downloads);
  a.shapes = [{ id: 's1', type: 'rectangle' }]; a.props.onChange(); await a.run();
  const saved = Object.values(rows).find((r) => r.elements && r.elements.length === 1);
  check('a drawn shape reaches the store', !!saved, rows);
  check('the board says it is saved', /saved on this device/.test(a.pill()), a.pill());
  check('an edit asks for no download', a.downloads === 0, a.downloads);
  saved.appState.viewBackgroundColor = '#121212';
  const b = open(rows); await b.run();
  check('the shape is there when the app opens again', b.shapes.length === 1 && b.shapes[0].id === 's1', b.shapes);
  check('the dark theme gets a canvas its lines can be seen on, on a new board and on an old one',
    a.props.initialData.appState.viewBackgroundColor === '#ffffff' && b.props.initialData.appState.viewBackgroundColor === '#ffffff');
  // Deleting the open board opens another one, and used to save that one before its editor was up: as an empty board.
  b.els['g-new'].on.click(); await b.run();
  const fresh = Object.values(rows).find((r) => r.elements && r.id !== saved.id);
  const bin = { dataset: {}, classList: { add() {}, remove() {} } }; const li = { getAttribute: () => fresh.id };
  const press = () => b.els['g-list'].on.click({ target: { closest: (s) => (s === 'li' ? li : s === '.row-del' ? bin : null) } });
  press(); press(); await b.run();
  check('deleting the open board leaves the other board its shapes', !rows[fresh.id] && rows[saved.id].elements.length === 1, rows);
  console.log(failures ? '\n' + failures + ' failing' : '\nall pass');
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
