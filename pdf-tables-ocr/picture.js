// A page with a table is chosen; its rows are shown.
module.exports = async (f, page, ui) => { await f.locator('input[type=file]').first().setInputFiles(ui.file('ferry.pdf')); await ui.wait(12000); };
