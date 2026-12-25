// Packs Spot the Change and party-kit into one App GIF.  Run:  node spot-the-change/build.mjs
import { buildGame } from '../party-kit/build.mjs';
import { spotIcon } from './icon.mjs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
await buildGame({
  dir,
  scripts: ['content.js', 'game.js', 'secret.js', 'app.js'],
  side: ['taps'],
  icon: spotIcon(),
  check(files, manifest) {
    if (manifest.data.save.visibility !== 'private') throw new Error('manifest.data.save must be private');
    if (manifest.capabilities.camera || manifest.capabilities.microphone) throw new Error('this game never touches a camera or a microphone: people watch each other in the meeting');
    if (!/prefers-reduced-motion/.test(files['style.css'])) throw new Error('style.css must respect reduced motion');
    if (/zone-[a-z]+/.test(files['i18n/en.json'])) throw new Error('zone tokens never appear in words on screen');
  }
});
