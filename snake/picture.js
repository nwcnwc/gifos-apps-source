// After the first apple.
module.exports = async (frame, page, ui) => { await ui.press(/Play Game|New game/i); await page.keyboard.press('ArrowRight'); await ui.wait(900); };
