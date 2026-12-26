// Packs Head Count and party-kit into one App GIF.  Run:  node head-count/build.mjs
import { buildGame } from '../party-kit/build.mjs';
import { headCountIcon } from './icon.mjs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
await buildGame({
  dir,
  scripts: ['content.js', 'game.js', 'secret.js', 'app.js'],
  icon: headCountIcon(),
  check(files, manifest) {
    if (manifest.data.save.visibility !== 'private') throw new Error('manifest.data.save must be private');
    if (manifest.capabilities.stage) throw new Error('the story is told from the own picture: the game asks for no Stage');
    const n = (files['content.js'].match(/"id":"hc\d+"/g) || []).length;
    if (n < 150) throw new Error('at least 150 statements, found ' + n);
    if (/commitValue\(|checkValue\(/.test(files['app.js'])) throw new Error('secrets are handled in secret.js and game.js, not in the screens');
    if (!/prefers-reduced-motion/.test(files['style.css'])) throw new Error('style.css must respect reduced motion');
  }
});
