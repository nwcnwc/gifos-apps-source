// Floppy Bird's moving icon: our bird bobbing past a pipe. The frames are in art/icon.json, made from art/draw.mjs.
import { readFileSync } from 'node:fs';
export function floppyBirdIcon() {
  const ic = JSON.parse(readFileSync(new URL('./art/icon.json', import.meta.url), 'utf8'));
  return { ...ic, frames: ic.frames.map((f) => new Uint8Array(Buffer.from(f, 'base64'))) };
}
