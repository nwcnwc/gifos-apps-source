// party-kit build helper: packs one game folder plus the kit into a single App GIF, after checking the
// things the platform (and the kit) need. A game's build.mjs is a few lines:
//
//   import { buildGame } from '../party-kit/build.mjs';
//   import { icon } from './icon.mjs';
//   await buildGame({ dir: import.meta.dirname, scripts: ['words.js', 'game.js', 'app.js'], icon: icon() });
//
// Needs Node 20 or newer. The GIF codec is the site's own (gifos-app/js/gifos-gif.js), found beside this
// repository or at $GIFOS_APP_DIR.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';

const kitDir = dirname(fileURLToPath(import.meta.url));
export const KIT_SCRIPTS = ['nacl-fast.js', 'core.js', 'table.js', 'play.js', 'room.js', 'ui.js', 'fx.js'];
export const LANGS = ['en', 'de', 'es', 'ru', 'zh-Hans'];
const BANNED = ['fetch(', 'XMLHttpRequest', 'WebSocket(', 'sendBeacon', 'eval(', 'new Function(', 'localStorage', 'sessionStorage', 'indexedDB', 'importScripts', 'document.cookie'];

function fail(msg) { throw new Error('party-kit build: ' + msg); }

// o.dir      the game folder
// o.scripts  the game's own scripts, in load order (index.html must load party-kit.js first, then these)
// o.icon     the icon animation for gif.encode({ preview })
// o.extra    more files to pack: { 'NOTICE.txt': text }
// o.side     the side collections the game passes to Party.start (checked against the manifest)
// o.main     the main collection (default 'table')
// o.check    (files, manifest) => void, the game's own checks; throw to stop the build
// o.out      where to write the GIF (default <site>/apps/<appId>/<appId>.gif)
export async function buildGame(o) {
  const dir = o.dir, read = (p) => readFileSync(join(dir, p), 'utf8');
  const site = process.env.GIFOS_APP_DIR || join(kitDir, '..', '..', 'gifos-app');
  if (!existsSync(join(site, 'js', 'gifos-gif.js'))) fail('the site checkout was not found at ' + site + ' (set GIFOS_APP_DIR)');
  await import(join(site, 'js', 'gifos-gif.js'));
  const gif = globalThis.GifOS.gif;
  const manifest = JSON.parse(read('manifest.json'));
  const slug = manifest.appId;
  const html = read('index.html');
  const files = { 'manifest.json': JSON.stringify(manifest), 'index.html': html };

  // ---- the kit, as one script and one stylesheet ----
  const cats = {};
  for (const l of LANGS) {
    const kit = JSON.parse(readFileSync(join(kitDir, 'i18n', l + '.json'), 'utf8'));
    if (!existsSync(join(dir, 'i18n', l + '.json'))) fail('i18n/' + l + '.json is missing: every game ships all five languages');
    const own = JSON.parse(read('i18n/' + l + '.json'));
    for (const k of Object.keys(own)) if (k.startsWith('party.')) fail('i18n/' + l + '.json: keys that start with "party." belong to the kit (' + k + ')');
    cats[l] = Object.assign({}, kit, own);
    files['i18n/' + l + '.json'] = JSON.stringify(cats[l]);
  }
  files['party-kit.js'] = KIT_SCRIPTS.map((f) => readFileSync(join(kitDir, f), 'utf8')).join('\n;\n') +
    '\n;Party.EN = ' + JSON.stringify(cats.en).replace(/</g, '\\u003c') + ';\n';
  files['party-kit.css'] = readFileSync(join(kitDir, 'party.css'), 'utf8');
  for (const s of o.scripts) files[s] = read(s);
  if (existsSync(join(dir, 'style.css'))) files['style.css'] = read('style.css');
  const help = existsSync(join(dir, 'help.md')) ? read('help.md') : '';
  if (help.trim().length < 400) fail('help.md is missing or too short: the Help button needs a real guide');
  files['help.md'] = help;
  Object.assign(files, o.extra || {});

  // ---- words: every key used is in every catalog, and all catalogs have the same keys ----
  const used = new Set();
  const src = o.scripts.map((s) => files[s]).join('\n') + KIT_SCRIPTS.map((f) => readFileSync(join(kitDir, f), 'utf8')).join('\n');
  for (const m of src.matchAll(/\b(?:T|Party\.t)\(\s*'([\w.]+)'\s*[,)]/g)) used.add(m[1]);
  for (const m of html.matchAll(/data-i18n(?:-placeholder|-label)?="([\w.]+)"/g)) used.add(m[1]);
  for (const l of LANGS) {
    for (const k of used) if (!(k in cats[l])) fail('i18n/' + l + '.json lacks "' + k + '"');
    for (const k of Object.keys(cats.en)) if (!(k in cats[l])) fail('i18n/' + l + '.json lacks "' + k + '" (en has it)');
    for (const k of Object.keys(cats[l])) if (!(k in cats.en)) fail('i18n/' + l + '.json has "' + k + '", en does not');
  }

  // ---- the page ----
  let at = html.indexOf('src="party-kit.js"');
  if (at < 0) fail('index.html must load party-kit.js');
  for (const s of o.scripts) {
    const i = html.indexOf('src="' + s + '"');
    if (i < 0) fail('index.html does not load ' + s);
    if (i < at) fail('index.html must load ' + s + ' after party-kit.js and in the order given to buildGame');
    at = i;
  }
  if (!html.includes('href="party-kit.css"')) fail('index.html must link party-kit.css');
  if (files['style.css'] && !html.includes('href="style.css"')) fail('index.html does not link style.css');
  if (/type=["']module["']/.test(html)) fail('index.html uses type=module: the runtime drops module scripts');
  if (/<(script|link|img|iframe|audio|video|source)[^>]+(src|href)=["'](https?:)?\/\//i.test(html)) fail('index.html loads a remote file: everything must be inside the GIF');
  if (/>\s*Invite\s*</.test(html) || /id=["']invite/i.test(html)) fail('Invite is the system\'s button: a game never draws one');
  if (!/name=["']viewport["']/.test(html)) fail('index.html needs a viewport meta tag');
  for (const [n, s] of Object.entries(files)) {
    if (n.endsWith('.css') && /@import|url\(\s*["']?(https?:)?\/\//i.test(s)) fail(n + ' loads a remote file');
    if (!n.endsWith('.js')) continue;
    for (const bad of BANNED) if (s.includes(bad)) fail(n + ' uses ' + bad + ': nothing leaves the app, and saved state lives only in gifos.db');
    if (/<\/script/i.test(s)) fail(n + ' contains </script and cannot be inlined safely');
    if (/^\s*(export|import)\s/m.test(s) || /import\.meta/.test(s)) fail(n + ' uses module syntax: scripts are classic scripts');
  }
  // the rules file is pure: no page, no platform
  if (files['game.js'] && /\bdocument\.|\bgifos\.|\bsetTimeout\(|\bsetInterval\(|Date\.now\(/.test(files['game.js'])) {
    fail('game.js must be pure rules (no document, gifos, timers or clock): put those in app.js');
  }

  // ---- the manifest ----
  const cap = manifest.capabilities || {};
  if (cap.db !== true || cap.multiplayer === false) fail('manifest.capabilities needs db: true and multiplayer on');
  if (cap.network || cap.pool || cap.api) fail('a party game declares no network');
  if (!Number.isInteger(manifest.minBuild) || manifest.minBuild < 5861) fail('minBuild must be 5861 or higher (gifos.room)');
  const room = manifest.room || {};
  if (!room.seats || room.turns !== 'free') fail('manifest.room needs seats and turns: "free"');
  if (room.moves && room.moves.length) fail('manifest.room.moves must be empty: players write their own rows, the kit checks them');
  const data = manifest.data || {};
  for (const c of [o.main || 'table'].concat(o.side || [])) {
    if (!data[c] || data[c].visibility !== 'read-write') fail('manifest.data.' + c + ' must be "read-write": it is a shared collection');
  }
  if (o.check) o.check(files, manifest);

  // ---- the game's own tests, then the GIF ----
  if (existsSync(join(dir, 'test.js'))) {
    const r = spawnSync(process.execPath, [join(dir, 'test.js')], { encoding: 'utf8' });
    if (r.status !== 0) fail('test.js failed:\n' + (r.stdout || '').split('\n').filter((x) => !x.startsWith('PASS')).join('\n') + r.stderr);
  } else fail('test.js is missing: the rules need node tests');
  const bytes = await gif.encode(files, { preview: o.icon, accent: manifest.accent });
  const out = o.out || join(site, 'apps', slug, slug + '.gif');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, bytes);
  console.log('wrote ' + slug + '.gif: ' + (bytes.length / 1024).toFixed(0) + ' KB from ' + Object.keys(files).length + ' files');
  return { out, bytes: bytes.length, files: Object.keys(files) };
}
