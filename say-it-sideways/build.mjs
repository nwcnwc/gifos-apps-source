// Packs Say It Sideways and party-kit into one App GIF.  Run:  node say-it-sideways/build.mjs
import { buildGame } from '../party-kit/build.mjs';
import { icon } from './icon.mjs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
await buildGame({
  dir,
  scripts: ['content.js', 'game.js', 'secret.js', 'app.js'],
  icon: icon(),
  check(files, manifest) {
    if (manifest.room.seats !== 8 || manifest.room.min !== 3) throw new Error('the table is three to eight: two heats of four at most');
    if (manifest.data.save.visibility !== 'private') throw new Error('manifest.data.save must be private');
    if (manifest.capabilities.camera || manifest.capabilities.microphone) throw new Error('voices and faces come through the meeting: the game asks for no camera or microphone');
    const lines = (files['content.js'].match(/"id":"sl\d+"/g) || []).length, manners = (files['content.js'].match(/"id":"sm-/g) || []).length;
    if (lines < 60 || manners < 120) throw new Error('the game needs at least 60 lines and 120 manners, found ' + lines + ' and ' + manners);
    if (/seal\(|\.open\(/.test(files['secret.js'])) throw new Error('this game boxes nothing: the manner is a private fair draw and votes are commitments');
  }
});
