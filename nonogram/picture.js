// A 10 by 10 puzzle, half done: the app's own Hint button fills the cells.
module.exports = async (frame, page) => { await frame.selectOption('#size', '10'); await page.waitForTimeout(700); for (let i = 0; i < 34; i++) { await frame.locator('#hint').click(); await page.waitForTimeout(60); } };
