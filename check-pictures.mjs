// A store picture shows the running app. A painted one hid an app that had never started (Polygon Shredder, 2026-12-25).
//   node check-pictures.mjs [--base origin/main]
// Asked of every app updated after SINCE (its listing says so) and of every app that differs from --base:
//   screenshot.json says how, from which version and on which day screenshot.png was taken, and its sha256 is that very picture;
//   build.mjs does not write screenshot.png.
// Take one with the gifos repo: node test/store-open/picture.js --site ../gifos-app --src ../gifos-apps-source <slug>
import { readFileSync, readdirSync, existsSync } from 'node:fs'; import { createHash } from 'node:crypto'; import { execFileSync } from 'node:child_process'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const SINCE = '2026-12-25', root = process.env.PICTURES_ROOT || dirname(fileURLToPath(import.meta.url)), i = process.argv.indexOf('--base'), json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const changed = new Set(i < 0 ? [] : execFileSync('git', ['-C', root, 'diff', '--name-only', process.argv[i + 1]], { encoding: 'utf8', maxBuffer: 1e8 }).split('\n').map((f) => f.split('/')[0]));
let bad = 0, asked = 0, old = 0;
for (const s of readdirSync(root).sort()) { const at = (f) => join(root, s, f); if (s[0] === '.' || !existsSync(at('listing.json'))) continue;
  const l = json(at('listing.json')); if (!changed.has(s) && !((l.updated || l.releaseDate || '') > SINCE)) { if (!existsSync(at('screenshot.json'))) old++; continue; }
  asked++; const say = (t) => { bad++; console.log('FAIL ' + s + ': ' + t); }, pic = l.cover || 'screenshot.png';
  if (existsSync(at('build.mjs')) && /writeFileSync\([^;]*(screenshot\.png|shotPath)[^;]*;/.test(readFileSync(at('build.mjs'), 'utf8'))) say('build.mjs writes the store picture; it must be taken from the running app');
  if (!existsSync(at('screenshot.json'))) { say('no screenshot.json: how, from which version and when was the store picture taken?'); continue; }
  const n = json(at('screenshot.json')); for (const k of ['how', 'appVersion', 'date', 'sha256']) if (!n[k]) say('screenshot.json has no ' + k);
  if (!/^\d{4}-\d\d-\d\d$/.test(n.date || '')) say('screenshot.json: date is not a day'); if (!existsSync(at(pic)) || createHash('sha256').update(readFileSync(at(pic))).digest('hex') !== n.sha256) say('the picture is not the one screenshot.json speaks of');
}
console.log((bad ? 'pictures: ' + bad + ' faults' : 'pictures ok') + ', ' + asked + ' apps asked, ' + old + ' older ones still without a note'); process.exit(bad ? 1 : 0);
