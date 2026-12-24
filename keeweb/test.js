// LOCK EMPTIES THE PAGE AT ONCE, AND LOSES NOTHING.
//
// Lock used to wait for the save, and the save waited for an answer to a
// download question, so an open vault could stay on screen for as long as
// nobody answered. This plays app.js on a small fake page with a stand-in
// vault engine whose save, and a store whose put, answer only when told to.
//
// Run:  node keeweb/test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
let failures = 0;
const check = (n, c, extra) => {
  console.log((c ? 'PASS' : 'FAIL') + ' — ' + n + (extra !== undefined && !c ? '  ' + JSON.stringify(extra) : ''));
  if (!c) failures++;
};
const turn = () => new Promise((r) => setImmediate(r));
const settle = async () => { for (let i = 0; i < 30; i++) await turn(); };
const held = () => { const h = {}; h.p = new Promise((res, rej) => { h.ok = res; h.no = rej; }); return h; };

function open() {
  const S = { saves: 0, active: 0, overlap: 0, puts: [], downloads: 0, rows: {}, holdSave: null, holdPut: null, timers: new Map(), seq: 0 };
  // ---- the page: elements by id; what a screen writes as HTML gives its boxes their values
  const els = {};
  const plain = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const el = (id) => els[id] || (els[id] = {
    id, value: '', textContent: '', className: '', hidden: false, on: {}, _html: '',
    get innerHTML() { return this._html; },
    set innerHTML(h) {
      for (const m of this._html.matchAll(/\bid="([^"]+)"/g)) delete els[m[1]];
      this._html = h;
      for (const m of h.matchAll(/<input\b[^>]*\bid="([^"]+)"[^>]*?\bvalue="([^"]*)"/g)) el(m[1]).value = plain(m[2]);
      for (const m of h.matchAll(/<textarea id="([^"]+)">([^<]*)</g)) el(m[1]).value = plain(m[2]);
    },
    addEventListener(t, fn) { (this.on[t] = this.on[t] || []).push(fn); },
    fire(t, target) { (this.on[t] || []).forEach((fn) => fn({ target: target || this })); },
    querySelector: () => el(id + ' >'), focus() {}, select() {},
    classList: { add() {}, remove() {} },
  });
  const document = { hidden: false, getElementById: el, querySelectorAll: () => [], addEventListener() {} };
  // ---- a vault engine with the shape app.js uses; the "file" is JSON
  const entry = (id, f) => ({ uuid: id, fields: new Map(Object.entries(f || {})), setField(k, v) { this.fields.set(k, v); } });
  const vault = (d) => {
    const root = { uuid: 'root', name: 'Root', groups: [], entries: d.entries.map(([id, f]) => entry(id, f)) };
    return {
      meta: { name: d.name }, getDefaultGroup: () => root,
      createEntry() { const e = entry('e' + (root.entries.length + 1)); root.entries.push(e); return e; },
      async save() {
        S.saves++; S.active++; S.overlap = Math.max(S.overlap, S.active);
        if (S.holdSave) await S.holdSave.p; else await turn();
        S.active--;
        return new TextEncoder().encode(JSON.stringify({ pw: 'example-pass-1', name: d.name, entries: root.entries.map((e) => [e.uuid, Object.fromEntries(e.fields)]) })).buffer;
      },
    };
  };
  const kdbxweb = {
    ByteUtils: { bytesToBase64: (u) => Buffer.from(u).toString('base64'), base64ToBytes: (b) => new Uint8Array(Buffer.from(b, 'base64')) },
    ProtectedValue: { fromString: (t) => t },
    Credentials: function (pw) { this.pw = pw; this.ready = Promise.resolve(); },
    CryptoEngine: { setArgon2Impl() {} },
    Kdbx: {
      create: (c, name) => vault({ name, entries: [] }),
      load: async (ab, c) => { const d = JSON.parse(new TextDecoder().decode(ab)); if (d.pw !== c.pw) throw new Error('InvalidKey'); return vault(d); },
    },
  };
  const gifos = {
    db: () => ({
      get: async (id) => S.rows[id] || null,
      put: async (rec) => { S.puts.push(rec); if (S.holdPut) await S.holdPut.p; S.rows[rec.id] = rec; return rec; },
    }),
    save: () => { S.downloads++; return new Promise(() => {}); },
  };
  // Timers run only when the test says so; the five-minute one is found by its length.
  const box = {
    console, document, kdbxweb, gifos, TextEncoder, TextDecoder, URL, crypto: globalThis.crypto,
    setTimeout: (fn, ms) => { S.timers.set(++S.seq, { fn, ms }); return S.seq; }, clearTimeout: (n) => S.timers.delete(n),
    setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0,
  };
  box.window = box;
  vm.createContext(box);
  vm.runInContext(read('app.js'), box, { filename: 'app.js' });
  S.el = el;
  S.run = (ms) => { for (const [n, t] of [...S.timers]) if (t.ms === ms) { S.timers.delete(n); t.fn(); } };
  S.settle = async () => { for (let i = 0; i < 4; i++) { S.run(100); S.run(0); await settle(); } };
  S.unlock = async (pw) => { el('pw-unlock').value = pw; el('btn-unlock').onclick(); await S.settle(); };
  S.type = (id, v) => { el(id).value = v; el('detail').fire('input', el(id)); };
  S.page = () => ['detail', 'list', 'groups'].map((i) => el(i).innerHTML).join('') + ['pw-unlock', 'pw-new', 'pw-new2', 'pw-import', 'search', 'ask-input'].map((i) => el(i).value).join('');
  S.locked = () => el('app').hidden === true && el('gate').hidden === false && S.page() === '' && !Object.keys(els).some((i) => /^d-/.test(i));
  S.stored = () => JSON.parse(Buffer.from(S.rows.current.b64, 'base64')).entries[0][1];
  S.ready = async () => {
    await settle();
    el('new-name').value = 'Test'; el('pw-new').value = el('pw-new2').value = 'example-pass-1';
    el('btn-create').onclick(); await S.settle();
    el('btn-new-entry').onclick(); await S.settle();
  };
  return S;
}

(async function main() {
  {
    const S = open(); await S.ready();
    check('a new vault opens, with an entry in it', S.el('app').hidden === false && /New entry/.test(S.el('list').innerHTML));
    S.type('d-title', 'Zebra'); S.type('d-pass', 'made-up-1'); S.el('d-save').onclick(); S.run(450); await S.settle();
    check('Save entry reaches the store', S.stored().Title === 'Zebra' && S.stored().Password === 'made-up-1', S.stored());

    // the save never answers
    S.type('d-notes', 'typed just before Lock'); S.el('search').value = 'Zeb';
    S.holdSave = held(); const before = S.saves;
    S.el('btn-lock').onclick();
    check('Lock empties the page in the same turn', S.locked(), S.page().slice(0, 200));
    check('and does so before any saving starts', S.saves === before, S.saves - before);
    await S.settle();
    check('the page stays locked while the save goes unanswered', S.locked() && S.saves === before + 1);
    S.el('pw-unlock').value = 'example-pass-1'; S.el('btn-unlock').onclick(); await S.settle();
    check('Unlock waits for that save, rather than open the vault from before it', S.el('app').hidden === true);
    S.holdSave.ok(); S.holdSave = null; await S.settle();
    S.el('list').fire('click', { closest: () => ({ getAttribute: () => 'e1' }) });
    check('what was typed just before Lock is there after it', S.el('app').hidden === false && S.el('d-notes').value === 'typed just before Lock' && S.stored().Notes === 'typed just before Lock', S.stored());
  }
  {
    const S = open(); await S.ready();
    S.type('d-title', 'Early'); S.el('d-save').onclick(); S.holdSave = held(); S.run(450); await S.settle();
    S.type('d-title', 'Late'); S.el('btn-lock').onclick();
    check('Lock does not wait for a save already on its way', S.locked());
    const h = S.holdSave; S.holdSave = null; h.ok(); await S.settle();
    check('the later change is the one kept', S.stored().Title === 'Late', S.stored());
    check('two saves never overlap', S.overlap === 1, S.overlap);
  }
  {
    const S = open(); await S.ready();
    S.type('d-title', 'Kept'); S.holdPut = held(); S.holdPut.no(new Error('no room')); S.holdPut.p.catch(() => {});
    S.el('btn-lock').onclick(); await S.settle();
    check('a failed save still locks, and says so', S.locked() && /not saved/.test(S.el('unlock-status').textContent), S.el('unlock-status').textContent);
    S.holdPut = null;
    await S.unlock('example-pass-2');
    check('a wrong password is refused', S.el('app').hidden === true && /Wrong password/.test(S.el('unlock-status').textContent));
    await S.unlock('example-pass-1');
    check('unlocking brings the change back and saves it', S.el('app').hidden === false && S.stored().Title === 'Kept', S.stored());
  }
  {
    const S = open(); await S.ready();
    S.type('d-notes', 'left open'); S.el('d-del').onclick();
    S.holdSave = held(); S.run(5 * 60 * 1000);
    check('five idle minutes lock the same way, an open question included', S.locked() && S.el('ask').hidden === true);
    S.holdSave.ok(); S.holdSave = null; await S.settle();
    check('and keep what was typed', S.stored().Notes === 'left open' && /5 minutes idle/.test(S.el('unlock-status').textContent), S.stored());
    check('the app never asks for a download on its own', S.downloads === 0, S.downloads);
  }
  {
    // The real key derivation: other work gets a turn while it runs.
    let impl = null; let turns = 0; let done = false;
    const box = { console, MessageChannel, TextEncoder, TextDecoder, crypto: globalThis.crypto, kdbxweb: { CryptoEngine: { setArgon2Impl: (f) => { impl = f; } } } };
    box.window = box; vm.createContext(box); vm.runInContext(read('vendor/argon2.js'), box);
    const run = impl(new Uint8Array(32), new Uint8Array(16).fill(7), 8192, 2, 32, 1, 0, 0x13).then((h) => { done = true; return h; });
    while (!done) { await turn(); if (!done) turns++; }
    check('a long key derivation lets the page work in between', turns > 2 && (await run).byteLength === 32, turns);
  }
  console.log(failures ? '\n' + failures + ' failing' : '\nall pass');
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
