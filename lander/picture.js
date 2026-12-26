// Low over the ground, engine burning.
module.exports = async (f, page, ui) => { const b = await f.locator('#thrust').boundingBox(); await page.mouse.move(b.x + 40, b.y + 10); await page.mouse.down(); await ui.wait(120); await page.mouse.up(); await ui.wait(2500); await page.mouse.down(); await ui.wait(450); };
