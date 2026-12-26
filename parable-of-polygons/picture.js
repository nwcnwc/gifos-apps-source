// The first board to sort.
module.exports = async (frame, page, ui) => { await ui.tap(600, 420); await ui.keys('ArrowRight ArrowUp', 100); await frame.evaluate(() => document.getElementById('man-board').scrollIntoView({ block: 'center' })); await ui.wait(1500); };
