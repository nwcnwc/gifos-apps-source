// Packs Show-Off Showdown and party-kit into one App GIF.  Run:  node show-off-showdown/build.mjs
import { buildGame } from '../party-kit/build.mjs';
import { showOffIcon } from './icon.mjs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
await buildGame({
  dir,
  scripts: ['content.js', 'game.js', 'secret.js', 'app.js'],
  icon: showOffIcon(),
  check(files, manifest) {
    const n = (files['content.js'].match(/"id":"so\d+"/g) || []).length;
    if (n < 120) throw new Error('the game needs at least 120 briefs, found ' + n);
    if (manifest.data.save.visibility !== 'private') throw new Error('manifest.data.save must be private: it holds this device\'s own notes');
    if (Object.keys(manifest.capabilities).some((c) => c !== 'db' && c !== 'multiplayer')) throw new Error('the game asks for nothing but its rows: cameras and the Stage are the meeting\'s');
    if (!/prefers-reduced-motion/.test(files['style.css'])) throw new Error('style.css must honour reduced motion');
    if (!files['secret.js'].includes('commitValue') || /"v":\s*[01]/.test(files['game.js'])) throw new Error('votes must be committed before they are shown');
  }
});
