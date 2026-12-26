// The first wave.
module.exports = async (frame, page, ui) => { await ui.tap(600, 400); await ui.wait(1500); for (let i = 0; i < 10; i++) { await ui.move(600 + 250 * Math.cos(i), 360 + 200 * Math.sin(i)); await page.mouse.down(); await ui.wait(180); await page.mouse.up(); } };
