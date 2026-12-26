// Gold, opened.
module.exports = async (frame, page, ui) => { await frame.locator('.cell').filter({ hasText: /^79/ }).click(); await ui.wait(400); };
