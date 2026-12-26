// A small library: pictures made in other apps here, a clip and a tune.
const fs = require('fs'), path = require('path');
module.exports = async (f, page, ui) => { const from = (s, name) => ({ name: name + '.png', mimeType: 'image/png', buffer: fs.readFileSync(path.join(__dirname, '..', s, 'screenshot.png')) }); const load = (n, name, mimeType) => ({ name, mimeType, buffer: fs.readFileSync(ui.file(n)) });
  const files = [load('island.png', 'Island.png', 'image/png'), from('paint', 'Our house'), from('trianglify-studio', 'Triangles'), from('fieldplay', 'Flow'), from('css-doodle', 'Pattern'), from('isocity', 'Little town'), from('polygon-shredder', 'Dust'), from('particle-life', 'Cells'), load('clip.mp4', 'Island clip.mp4', 'video/mp4'), load('tune.wav', 'Tune.wav', 'audio/wav')];
  for (const x of files) { const [ch] = await Promise.all([page.waitForEvent('filechooser'), f.locator('#add').click()]); await ch.setFiles(x); await ui.wait(1800); } await ui.wait(1500); };
