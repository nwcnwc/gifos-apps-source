// A file and its password.
module.exports = async (frame, page, ui) => { await frame.locator('input[type=file]').first().setInputFiles(ui.file('letter.txt')); await frame.click('#pw-gen'); await ui.wait(700); };
