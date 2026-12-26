// A recipe page, read.
module.exports = async (f, page, ui) => { await f.locator('input[type=file]').first().setInputFiles(ui.file('recipe.png')); await ui.wait(1500); await ui.press('Read text'); await f.waitForFunction(() => /lentils/.test(document.body.innerText + [...document.querySelectorAll('textarea')].map((t) => t.value).join()), null, { timeout: 90000 }); await ui.wait(800); };
