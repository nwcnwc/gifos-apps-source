// Packs Three Poses and party-kit into one App GIF.  Run:  node three-poses/build.mjs
import { buildGame } from '../party-kit/build.mjs';
import { posesIcon } from './icon.mjs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
await buildGame({
  dir,
  scripts: ['words.js', 'figures.js', 'game.js', 'secret.js', 'app.js'],
  side: ['stage'],
  icon: posesIcon(),
  check(files, manifest) {
    if (manifest.data.save.visibility !== 'private') throw new Error('manifest.data.save must be private');
    if (!manifest.capabilities.stage) throw new Error('the actor needs the stage capability');
    if (Object.keys(manifest.capabilities).some((k) => !['db', 'multiplayer', 'stage'].includes(k))) throw new Error('Three Poses uses no camera, microphone or network of its own');
    if (!files['style.css'].includes('prefers-reduced-motion')) throw new Error('style.css must respect people who ask for less motion');
  }
});
