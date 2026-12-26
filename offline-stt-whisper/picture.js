// A recording, written down on this computer.
const path = require('path');
module.exports = async (f, page, ui) => { await f.locator('#file').setInputFiles(path.join(path.dirname(ui.file('x')), '..', '..', 'fixtures', 'speech', 'en-1.wav')); await f.waitForFunction(() => /meeting room/i.test(document.getElementById('out').innerText || document.getElementById('out').value || ''), null, { timeout: 240000 }); await ui.wait(800); };
