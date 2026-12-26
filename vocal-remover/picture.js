// A track is chosen, thirty seconds, ready to go.
module.exports = async (f, page, ui) => { await f.locator('#file').setInputFiles(ui.file('tune.wav')); await ui.wait(2500); await f.selectOption('#length', { index: 1 }); await ui.wait(400); };
