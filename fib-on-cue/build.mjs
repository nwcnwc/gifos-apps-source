// Packs Fib on Cue and party-kit into one App GIF.  Run:  node fib-on-cue/build.mjs
import { buildGame } from '../party-kit/build.mjs';
import { fibOnCueIcon } from './icon.mjs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
await buildGame({
  dir,
  scripts: ['content.js', 'game.js', 'secret.js', 'app.js'],
  icon: fibOnCueIcon(),
  check(files, manifest) {
    if (manifest.data.save.visibility !== 'private') throw new Error('manifest.data.save must be private');
    if ((files['content.js'].match(/"id":/g) || []).length < 200) throw new Error('the pack needs at least 200 questions');
    // the hot seat's card is worked out on its own device: the rules file must never put it on the board before the reveal
    if (/\bcards?\s*:/.test(files['game.js'].replace(/FC\.card\b/g, ''))) throw new Error('game.js must not store a card on the board');
    if (!/prefers-reduced-motion/.test(files['style.css'])) throw new Error('the card flip must respect reduced motion');
  }
});
