// Render screenshot.png (the store cover) from the real page: the built index.html in gifos.app's own look (the
// runtime applies it from the manifest's "theme"), its English words, and a few made-up events this month.
// Needs Playwright: installed where Node finds it, or PLAYWRIGHT_DIR=<its folder>.
// Run:  node calendar/shot.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const dir = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_DIR || 'playwright');
const read = (p) => readFileSync(join(dir, p), 'utf8');
const site = (p) => readFileSync(join(dir, '..', '..', 'gifos-app', p), 'utf8');

// gifos.app's palette, the way a page on gifos.app has it (js/gifos-themes.js + themes/theme.js).
const W = { console };
W.window = W;
vm.createContext(W);
vm.runInContext(site('js/gifos-themes.js').replace(/document\.write\([^;]*\);/g, ''), W);
vm.runInContext(site('themes/theme.js'), W);
const html = W.GifOS.theme.appHtml(read('app.html').split('/*@ical*/').join(read('ical.js')), JSON.parse(read('manifest.json')).theme);

const EN = read('i18n/en.json');
const STUB = `
window.gifos = (function () {
  var EN = ${EN};
  var now = new Date(), y = now.getFullYear(), m = now.getMonth();
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var day = function (d) { return y + '-' + pad(m + 1) + '-' + pad(d); };
  var rows = { events: [
    { id: 'e1', d: day(3), title: 'Team breakfast' }, { id: 'e2', d: day(8), title: 'Dentist' },
    { id: 'e3', d: day(12), title: 'Book club' }, { id: 'e4', d: day(17), title: 'Piano lesson' },
    { id: 'e5', d: day(21), title: 'Birthday dinner' }, { id: 'e6', d: day(26), title: 'Weekend trip' }] };
  function fill(s, p) { return String(s).replace(/\\{(\\w+)\\}/g, function (x, k) { return p && p[k] != null ? p[k] : x; }); }
  return {
    i18n: { t: function (k, p) { return fill(EN[k] != null ? EN[k] : k, p); }, has: function (k) { return k in EN; }, load: function () { return Promise.resolve(); }, locale: function () { return 'en'; } },
    db: function (name) {
      rows[name] = rows[name] || [];
      var subs = [];
      var emit = function () { subs.forEach(function (cb) { cb(rows[name].slice()); }); };
      return {
        put: function (r) { rows[name] = rows[name].filter(function (x) { return x.id !== r.id; }).concat([r]); emit(); return Promise.resolve(r); },
        delete: function (id) { rows[name] = rows[name].filter(function (x) { return x.id !== id; }); emit(); return Promise.resolve(true); },
        getAll: function () { return Promise.resolve(rows[name].slice()); },
        subscribe: function (cb) { subs.push(cb); cb(rows[name].slice()); }
      };
    }
  };
})();
`;
const page0 = html.replace('<meta charset="utf-8">', '<meta charset="utf-8"><script>' + STUB + '</script>');
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.route('http://localhost/cover', (route) => route.fulfill({ contentType: 'text/html', body: page0 }));
  await page.goto('http://localhost/cover');
  await page.waitForTimeout(800);
  const png = await page.screenshot({ fullPage: false });
  writeFileSync(join(dir, 'screenshot.png'), png);
  console.log('wrote ' + join(dir, 'screenshot.png') + ' (' + png.length + ' bytes)');
} finally {
  await browser.close();
}
