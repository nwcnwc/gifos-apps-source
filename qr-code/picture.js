// A code made from a link.
module.exports = async (frame, page, ui) => { await ui.press(/^Link/); await frame.locator('input:visible, textarea:visible').first().fill('https://gifos.app'); await ui.wait(600); };
