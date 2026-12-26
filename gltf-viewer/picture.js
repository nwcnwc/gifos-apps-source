// A model opened.
module.exports = async (frame, page, ui) => { await frame.locator('input[type=file]').first().setInputFiles(ui.file('knot.glb')); await ui.wait(2500); };
