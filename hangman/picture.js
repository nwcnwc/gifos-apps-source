// A round under way: a few letters guessed.
module.exports = async (frame, page) => { await frame.locator('body').click({ position: { x: 6, y: 300 } }); for (const k of 'eatsq') { await page.keyboard.press(k); await page.waitForTimeout(200); } };
