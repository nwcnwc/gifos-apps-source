// Packs Sort Yourselves Out and party-kit into one App GIF.  Run:  node sort-yourselves-out/build.mjs
import { buildGame } from '../party-kit/build.mjs';
import { ladderIcon } from './icon.mjs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
await buildGame({
  dir,
  scripts: ['content.js', 'game.js', 'secret.js', 'app.js'],
  icon: ladderIcon(),
  check(files, manifest) {
    if (manifest.data.save.visibility !== 'private') throw new Error('manifest.data.save must be private');
    if (!/PARTY_CONTENT/.test(files['content.js']) || (files['content.js'].match(/"src":"https:/g) || []).length < 120) throw new Error('content.js needs at least 120 items, each with its source');
    if (!/touch-action:\s*none/.test(files['style.css'])) throw new Error('a tag needs touch-action: none so a finger drags it instead of scrolling');
    if (!files['app.js'].includes('data-dir="1"') || !files['app.js'].includes('data-dir="-1"')) throw new Error('every movable item needs an up and a down button as well as drag');
    if (!/prefers-reduced-motion/.test(files['style.css'])) throw new Error('style.css must respect reduced motion');
  }
});
