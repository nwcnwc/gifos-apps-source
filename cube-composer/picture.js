// Level 0.1 with the first function in the program.
module.exports = async (frame, page) => { await frame.locator('#available [data-id]').first().click(); await page.waitForTimeout(800); };
