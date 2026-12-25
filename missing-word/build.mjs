// Packs The Missing Word and party-kit into one App GIF.  Run:  node missing-word/build.mjs
import { buildGame } from '../party-kit/build.mjs';
import { wordIcon } from './icon.mjs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
await buildGame({
  dir,
  scripts: ['topics.js', 'game.js', 'secret.js', 'app.js'],
  side: ['stage'],
  icon: wordIcon(),
  check(files, manifest) {
    if (manifest.data.save.visibility !== 'private') throw new Error('manifest.data.save must be private');
    if (!manifest.capabilities.stage) throw new Error('the speaker needs the stage capability');
    const n = (files['topics.js'].match(/"id":"mw\d+"/g) || []).length;
    if (n < 150) throw new Error('at least 150 topics, found ' + n);
    if (/commitValue\(|checkValue\(/.test(files['app.js'])) throw new Error('votes are handled in secret.js and game.js, not in the screens');
    if (!files['style.css'].includes('prefers-reduced-motion')) throw new Error('style.css must respect reduced motion');
  }
});
