// A picture, compressed.
module.exports = async (frame, page, ui) => { await frame.locator('input[type=file]').first().setInputFiles(ui.file('island.png')); await ui.wait(6000); };
