/*
 * A satellite stops. NASA answers "no such picture" in a way a browser can only
 * report as a failed fetch, and the app must not call that "offline": it must
 * learn which days NASA has, say what is missing, and draw the same picture
 * from a satellite that is working. With the wire really gone it must still say
 * so. Runs the real wv-util, wv-data and wv-tiles against a pretend NASA.
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
let bad = 0;
const ok = (c, n) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) bad++; };
const TERRA = 'MODIS_Terra_CorrectedReflectance_TrueColor';

async function run(stopped, wire) {
  const w = { console, Promise, setTimeout, clearTimeout, setInterval, Date, Math, Map, Set, Uint8Array, Blob, JSON, String, Object,
    addEventListener() {}, document: { addEventListener() {} }, createImageBitmap: async () => ({ width: 512, close() {} }) };
  w.window = w;
  const asked = [];
  w.gifos = { fetch: async (url) => {
    asked.push(url);
    if (!wire.on) throw new Error('Failed to fetch');
    const id = url.replace('/1.0.0/', '/').split('/best/')[1].split('/')[0], last = stopped[id];
    if (/\.xml\?/.test(url)) {
      const end = last === undefined ? url.split('--')[1].slice(0, 10) : last;
      return { ok: true, status: 200, text: async () => '<Domain>' + (end ? '2000-02-24/' + end + '/P1D' : '') + '</Domain>' };
    }
    const day = url.split('/default/')[1].slice(0, 10);
    if (last !== undefined && (!last || day > last)) throw new Error('Failed to fetch');       // a 404 the browser hides
    return { ok: true, status: 200, headers: { 'content-type': 'image/jpeg' }, arrayBuffer: async () => new ArrayBuffer(8) };
  } };
  vm.createContext(w);
  for (const f of ['wv-util.js', 'wv-data.js', 'wv-tiles.js']) vm.runInContext(read(f), w);
  const D = w.WVData, T = w.WVTiles, cat = JSON.parse(read('assets/catalog.json'));
  D.catalog = cat; D.byId = {}; cat.layers.forEach((l) => { D.byId[l.id] = l; });
  if (D.records) D.onUnknown = T.askRecord;
  const day = w.WVUtil.latestDay(), L = D.layer(TERRA);
  const look = () => { const S = D.source ? D.source(L, day) : L; if (S) for (let c = 0; c < 5; c++) T.want(S, T.timeOf(S, day, 0), 1, 0, c, 0); return S; };
  look(); await new Promise((r) => setTimeout(r, 300));
  look(); await new Promise((r) => setTimeout(r, 300));
  const S = look(); await new Promise((r) => setTimeout(r, 300));
  return { net: T.net, S, cov: D.coverage(L, day), fetched: T.stats.fetched, D, L, asked };
}

(async () => {
  let r = await run({ [TERRA]: '2026-12-02', VIIRS_SNPP_CorrectedReflectance_TrueColor: '' }, { on: true });
  ok(r.net === 'live', 'a stopped satellite is not "offline" (' + r.net + ')');
  ok(!r.cov.ok && /2 Dec/.test(r.cov.why || ''), 'the layer says what is missing: ' + r.cov.why);
  ok(r.S && r.S.id !== TERRA && r.fetched > 0, 'another satellite\'s picture is drawn: ' + (r.S && r.S.sub) + ', ' + r.fetched + ' tiles');
  ok(r.D.source && r.D.source(r.L, '2019-06-01').id === TERRA, 'on a day it has, the chosen satellite is drawn');

  r = await run({ [TERRA]: '2026-12-02', VIIRS_NOAA21_CorrectedReflectance_TrueColor: '2026-12-10', VIIRS_NOAA20_CorrectedReflectance_TrueColor: '2026-12-10' }, { on: true });
  ok(r.S && /SNPP|Aqua/.test(r.S.id), 'when the next one stops too, the one after it is drawn: ' + (r.S && r.S.sub));

  r = await run({}, { on: false });
  ok(r.net === 'offline', 'with no connection it does say offline (' + r.net + ')');
  process.exit(bad ? 1 : 0);
})();
