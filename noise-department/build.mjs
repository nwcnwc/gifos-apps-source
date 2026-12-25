// Packs Noise Department and party-kit into one App GIF.  Run:  node noise-department/build.mjs
import { buildGame } from '../party-kit/build.mjs';
import { hornIcon } from './icon.mjs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
await buildGame({
  dir,
  scripts: ['briefs.js', 'game.js', 'sound.js', 'secret.js', 'together.js', 'pictures.js', 'app.js'],
  icon: hornIcon(),
  side: ['clip', 'beat'],
  check(files, manifest) {
    if (manifest.data.save.visibility !== 'private') throw new Error('manifest.data.save must be private');
    const caps = Object.keys(manifest.capabilities).sort().join();
    if (caps !== 'db,microphone,multiplayer') throw new Error('Noise Department declares the microphone and nothing else, not ' + caps);
    if (/autoplay|getUserMedia/.test(files['app.js'] + files['index.html'])) throw new Error('a player\'s first tap starts the sound, and the microphone is the system\'s');
    if (!files['style.css'].includes('prefers-reduced-motion')) throw new Error('style.css must respect reduced motion');
  }
});
