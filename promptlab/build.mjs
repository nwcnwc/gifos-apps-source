// Pack promptlab/ into the finished, downloadable ../gifos-app/apps/promptlab/promptlab.gif.
// Copyright (c) 2026 Crowd Concepts, Inc. All rights reserved.
//
// A default app of one themed computer: its Home Screen installs this signed GIF from the store (gifos-app js/gifos-install.js
// `defaults`). What goes in: the app's files as committed here, its words (i18n/<locale>.json, en is the source and
// the others must have every key), its Help (help.md) and its icon (icon.json, the art of the computer it comes with). The computer's
// colours are not baked in: when the manifest names a "theme", the runtime applies the computer's palette when the
// app opens. Offline and deterministic: everything it reads is committed.
// Run:  node promptlab/build.mjs
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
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
const fail = (msg) => { throw new Error('promptlab/build.mjs: ' + msg); };

// the arguments a message names: {n}, or {n, plural, ...}; a branch's own words (R {Red}) are no arguments
const args = (s) => [...String(s).matchAll(/(?<!\w\s?)\{\s*([A-Za-z]\w*)\s*\}|\{\s*([A-Za-z]\w*)\s*,/g)].map((m) => m[1] || m[2]);
const PLAIN = /\{\s*\w+\s*,/;   // an English message with an ICU choice: a language may need fewer of its numbers
const FILES = ["index.html","help.md"];
const manifest = JSON.parse(read('manifest.json'));
if (manifest.appId !== 'promptlab') fail('the appId must stay "promptlab": every device files this app\'s saved data under it');
if (manifest.i18n) fail('the words travel in the GIF (i18n/<locale>.json), not in the site\'s catalogs');

const files = { 'manifest.json': JSON.stringify(manifest) };
for (const f of FILES) files[f] = /\.(js|html|md|txt|json|css)$/.test(f) ? read(f) : new Uint8Array(readFileSync(join(dir, f)));
if (existsSync(join(dir, 'i18n', 'en.json'))) {
  const EN = JSON.parse(read('i18n/en.json'));
  files['i18n/en.json'] = JSON.stringify(EN);
  for (const lang of ['de', 'es', 'ru', 'zh-Hans']) {
    const rel = 'i18n/' + lang + '.json';
    if (!existsSync(join(dir, rel))) fail(rel + ' is missing');
    const tr = JSON.parse(read(rel));
    for (const k of Object.keys(EN)) {
      if (!(k in tr)) fail(rel + ' is missing key ' + k);
      const en = String(EN[k]).match(/\{\s*\w+/g) || [];
      for (const v of args(tr[k])) if (!en.some((x) => x.replace(/\W/g, '') === v)) fail(rel + ' key ' + k + ' names {' + v + '}, which the English does not');
      if (!PLAIN.test(EN[k])) for (const x of en) if (!String(tr[k]).includes(x.replace(/\W/g, ''))) fail(rel + ' key ' + k + ' lost ' + x + '}');
    }
    files[rel] = JSON.stringify(tr);
  }
}
if (!files['help.md'] || files['help.md'].trim().length < 400) fail('help.md is missing or too short');

const ic = JSON.parse(read('icon.json'));
const preview = {
  width: ic.width, height: ic.height, numColors: ic.numColors, minCodeSize: ic.minCodeSize, delayCs: ic.delayCs, transparentIndex: ic.transparentIndex,
  palette: new Uint8Array(Buffer.from(ic.palette, 'base64')),
  frames: ic.frames.map((f) => new Uint8Array(inflateRawSync(Buffer.from(f, 'base64')))),
};
if (preview.frames.some((f) => f.length !== ic.width * ic.height)) fail('icon.json frames do not match its size');

const bytes = await gif.encode(files, { preview, accent: manifest.accent });
const out = join(dir, '..', '..', 'gifos-app', 'apps', 'promptlab', 'promptlab.gif');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, bytes);
console.log('wrote gifos-app/apps/promptlab/promptlab.gif —', (bytes.length / 1024).toFixed(0), 'KB, from', Object.keys(files).length, 'files');
