// Sixty seconds of animals: the word is up. The game takes the whole screen, so the window gets the picture's height before the start.
module.exports = async (f, page, ui) => { await ui.press('Animals'); await f.fill('#nm', 'Mia'); await page.setViewportSize({ width: 1200, height: 720 }); await ui.wait(400); await ui.press('Start'); await ui.wait(6500); };
