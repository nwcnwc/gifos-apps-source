// The first enemies.
module.exports = async (frame, page, ui) => { await ui.tap(594, 328); await ui.wait(1200); await page.mouse.down(); for (let i = 0; i < 22; i++) { await ui.move(600 + 260 * Math.cos(i / 2), 360 + 200 * Math.sin(i / 2)); await ui.wait(330); } };
