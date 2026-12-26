// Two sentences are on the list, and how the video will look.
module.exports = async (f, page, ui) => { await f.fill('#sentence-input', 'The cat sat on the mat.\nTom has a red hat.'); await ui.press('Add to the list'); await ui.wait(1000); await page.mouse.move(600, 500); await page.mouse.wheel(0, 380); await ui.wait(800); };
