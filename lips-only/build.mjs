// Packs Lips Only and party-kit into one App GIF.  Run:  node lips-only/build.mjs
import { buildGame } from '../party-kit/build.mjs';
import { lipsIcon } from './icon.mjs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
await buildGame({
  dir,
  scripts: ['phrases.js', 'game.js', 'secret.js', 'app.js'],
  icon: lipsIcon(),
  check(files, manifest) {
    if (manifest.data.save.visibility !== 'private') throw new Error('manifest.data.save must be private');
    if (Object.keys(manifest.capabilities).some((k) => k !== 'db' && k !== 'multiplayer')) throw new Error('Lips Only uses no camera, microphone or network of its own');
    if (!/"sets"|sets:/.test(files['phrases.js'])) throw new Error('phrases.js holds no sets');
    if (!files['style.css'].includes('prefers-reduced-motion')) throw new Error('the moving lips must stop for people who ask for less motion');
  }
});
