// The moving icon: a skier between the firs, the beast behind. The frames are in art/icon.json, made from art/draw.mjs.
import { readFileSync } from 'node:fs';
export function skiFreeIcon() {
  const ic = JSON.parse(readFileSync(new URL('./art/icon.json', import.meta.url), 'utf8'));
  return { ...ic, frames: ic.frames.map((f) => new Uint8Array(Buffer.from(f, 'base64'))) };
}
