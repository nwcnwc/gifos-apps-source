// Packs Drawphone and party-kit into one App GIF.  Run:  node drawphone/build.mjs
import { buildGame } from '../party-kit/build.mjs';
import { drawphoneIcon } from './icon.mjs';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
await buildGame({
  dir,
  scripts: ['words.js', 'game.js', 'secret.js', 'draw.js', 'app.js'],
  side: ['ink', 'art', 'deck'],
  icon: drawphoneIcon(),
  // The Telephone chain rules come from Drawphone by Tanner Krewson (MIT): the notice rides inside the GIF.
  extra: { 'COPYING-drawphone.txt': readFileSync(join(dir, 'vendor', 'COPYING-drawphone.txt'), 'utf8') },
  check(files, manifest) {
    if (!files['COPYING-drawphone.txt'].includes('Tanner Krewson')) throw new Error('the MIT notice is missing');
    if (manifest.data.save.visibility !== 'private') throw new Error('manifest.data.save must be private');
    if (!files['app.js'].includes("id: 'archive'")) throw new Error('finished Telephone rounds must stay in gifos.db("save")');
    if (!files['draw.js'].includes('quadraticCurveTo') || !files['draw.js'].includes('getCoalescedEvents')) throw new Error('the pad must smooth a finger stroke');
    if (!/touch-action:\s*none/.test(files['style.css'])) throw new Error('the pad needs touch-action: none so a finger draws instead of scrolling');
  }
});
