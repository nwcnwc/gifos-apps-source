// Pack calendar/ into the finished, downloadable ../gifos-app/apps/calendar/calendar.gif.
// Copyright (c) 2026 Crowd Concepts, Inc. All rights reserved.
//
// Calendar is a default app: every Home Screen installs this signed GIF from the store (gifos-app js/gifos-install.js
// `defaults`). Until 0.9.28 the page built it from js/calendar/*.html at seed time; the sources moved here unchanged.
//
// What goes in:
//   index.html, widget/index.html, serve/index.html  app.html, widget.html, serve.html with ical.js written into
//                                                    their /*@ical*/ marker, so each document stays one file
//   i18n/<locale>.json                               the words (en is the source; the others must have every key)
//   help.md                                          OS Help
//   icon.json                                        the Aurora pack's Calendar art (192 px, 6 frames), the icon the
//                                                    page drew for the seeded Calendar
// The OS look (the computer's colours) is not baked in: the manifest asks for "theme": "full" and the runtime applies
// the computer's palette when the app opens.
//
// Offline and deterministic: everything it reads is committed.
// Run:  node calendar/build.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { deflateRawSync, inflateRawSync } from 'node:zlib';

// Node 18's CompressionStream rejects 'deflate-raw' (the format gifos-gif.js uses). Buffer it and deflate at flush.
{
  const Orig = globalThis.CompressionStream;
  globalThis.CompressionStream = class CompressionStream {
    constructor(format) {
      if (format !== 'deflate-raw') {
        if (Orig) return new Orig(format);
        throw new TypeError('unsupported format ' + format);
      }
      const chunks = [];
      const ts = new TransformStream({
        transform(chunk) { chunks.push(Buffer.from(chunk)); },
        flush(controller) { controller.enqueue(new Uint8Array(deflateRawSync(Buffer.concat(chunks)))); },
      });
      this.readable = ts.readable;
      this.writable = ts.writable;
    }
  };
}
await import('../../gifos-app/js/gifos-gif.js'); // attaches globalThis.GifOS.gif

const dir = dirname(fileURLToPath(import.meta.url));
const gif = globalThis.GifOS.gif;
const read = (p) => readFileSync(join(dir, p), 'utf8');
const fail = (msg) => { throw new Error('calendar/build.mjs: ' + msg); };

const manifest = JSON.parse(read('manifest.json'));
if (manifest.appId !== 'calendar') fail('the appId must stay "calendar": every saved event on every device is filed under it');
if (manifest.i18n) fail('the words travel in the GIF (i18n/<locale>.json), not in the site\'s catalogs');
if (!manifest.provides || !(manifest.provides.data || []).includes('calendar') || manifest.provides.entry !== 'serve/index.html') fail('Calendar is the calendar data provider (serve/index.html)');
const wids = (manifest.widgets || []).map((w) => w.id + ':' + w.entry).sort().join(',');
if (wids !== 'month:widget/index.html,today:widget/index.html') fail('the Today and Month widgets are drawn by widget/index.html (got ' + wids + ')');
for (const c of ['events', 'calendars', 'invites', 'calendar_settings']) {
  if (!manifest.data || !manifest.data[c] || manifest.data[c].visibility !== 'private') fail('data.' + c + ' must be private: a calendar never leaves this device');
}

const lib = read('ical.js');
if (/<\/script/i.test(lib)) fail('ical.js contains </script — it cannot be written into a document');
const withLib = (name) => {
  const src = read(name);
  const parts = src.split('/*@ical*/');
  if (parts.length !== 2) fail(name + ' must hold exactly one /*@ical*/ marker');
  return parts.join(lib);
};

const EN = JSON.parse(read('i18n/en.json'));
const files = {
  'manifest.json': JSON.stringify(manifest),
  'index.html': withLib('app.html'),
  'widget/index.html': withLib('widget.html'),
  'serve/index.html': withLib('serve.html'),
  'i18n/en.json': JSON.stringify(EN),
};
for (const lang of ['de', 'es', 'ru', 'zh-Hans']) {
  const rel = 'i18n/' + lang + '.json';
  const tr = JSON.parse(read(rel));
  for (const k of Object.keys(EN)) {
    if (!(k in tr)) fail(rel + ' is missing key ' + k);
    for (const ph of String(EN[k]).match(/\{\w+\}/g) || []) if (!String(tr[k]).includes(ph)) fail(rel + ' key ' + k + ' lost placeholder ' + ph);
  }
  for (const k of Object.keys(tr)) if (!(k in EN)) fail(rel + ' has an extra key ' + k);
  files[rel] = JSON.stringify(tr);
}
const help = read('help.md');
if (help.trim().length < 400) fail('help.md is too short');
files['help.md'] = help;

const ic = JSON.parse(read('icon.json'));
const preview = {
  width: ic.width, height: ic.height, numColors: ic.numColors, minCodeSize: ic.minCodeSize, delayCs: ic.delayCs, transparentIndex: ic.transparentIndex,
  palette: new Uint8Array(Buffer.from(ic.palette, 'base64')),
  frames: ic.frames.map((f) => new Uint8Array(inflateRawSync(Buffer.from(f, 'base64')))),
};
if (preview.frames.some((f) => f.length !== ic.width * ic.height)) fail('icon.json frames do not match its size');

const bytes = await gif.encode(files, { preview, accent: manifest.accent });
const out = join(dir, '..', '..', 'gifos-app', 'apps', 'calendar', 'calendar.gif');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, bytes);
console.log('wrote gifos-app/apps/calendar/calendar.gif —', (bytes.length / 1024).toFixed(0), 'KB, from', Object.keys(files).length, 'files');
console.log('now sign it (scripts/sign-apps.mjs calendar) and refresh the store catalog: node scripts/build-app-catalog.mjs');
