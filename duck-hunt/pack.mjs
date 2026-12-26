/* Packs this port's own pictures and sounds into the scripts the app is built from: vendor/assets.js and the sound inside vendor/duckhunt.js.
 *   node pack.mjs      after art/sprites.mjs, make-sounds.py or vendor.mjs */
import { readFileSync, writeFileSync } from 'node:fs';
const at = (f) => new URL('vendor/' + f, import.meta.url), b64 = (f) => readFileSync(at(f)).toString('base64');
writeFileSync(at('assets.js'), ['window.__DH = window.__DH || {};', 'window.__DH.spritesJson = ' + JSON.stringify(JSON.parse(readFileSync(at('sprites.json'), 'utf8'))) + ';', 'window.__DH.spritesPngB64 = ' + JSON.stringify(b64('sprites.png')) + ';'].join('\n'));
const js = readFileSync(at('duckhunt.js'), 'utf8'), parts = js.split(/"src":\["data:audio\/ogg;base64,[A-Za-z0-9+/=]*"\]/);
if (parts.length !== 2) throw new Error('the sound is not where it was: ' + (parts.length - 1) + ' places');
writeFileSync(at('duckhunt.js'), parts.join('"src":["data:audio/ogg;base64,' + b64('audio.ogg') + '"]'));
console.log('packed');
