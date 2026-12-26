// Fresh words and the keys they make.
module.exports = async (frame, page, ui) => { await frame.locator('.btn.generate, .generate').first().click(); await ui.wait(2500); };
