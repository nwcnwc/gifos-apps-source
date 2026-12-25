// Packs Too Close and party-kit into one App GIF.  Run:  node too-close/build.mjs
import { buildGame } from '../party-kit/build.mjs';
import { tooCloseIcon } from './icon.mjs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
await buildGame({
  dir,
  scripts: ['content.js', 'game.js', 'secret.js', 'art.js', 'app.js'],
  side: ['live', 'crop'],
  icon: tooCloseIcon(),
  check(files, manifest) {
    if (manifest.data.save.visibility !== 'private') throw new Error('manifest.data.save must be private');
    if (manifest.capabilities.camera !== true) throw new Error('the manifest must declare the camera: a photo is taken through GifOS');
    if (!files['app.js'].includes("toDataURL('image/jpeg'")) throw new Error('a crop must be re-encoded as its own small picture');
    if (/clip-path|object-position|background-position/.test(files['style.css'])) throw new Error('a crop is never the whole picture hidden behind a clip');
    if (/getUserMedia|mediaDevices/.test(files['app.js'])) throw new Error('the app never opens the camera itself');
    const content = files['content.js'];
    for (const m of content.matchAll(/id: '(o-[a-z]+)'/g)) if (!files['art.js'].includes("ART['" + m[1] + "']")) throw new Error('no drawing for ' + m[1]);
  }
});
