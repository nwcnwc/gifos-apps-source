// A puzzle under way: the app's own Hint button fills some cells, then a cell is chosen.
module.exports = async (frame, page) => { for (let i = 0; i < 7; i++) { await frame.locator('#hint').click(); await page.waitForTimeout(120); } await page.keyboard.press('ArrowDown'); };
