// The first warehouse after a few pushes.
module.exports = async (frame, page) => { await frame.locator('h1, header, body').first().click({ position: { x: 4, y: 4 } }); for (const k of ['Up', 'Left', 'Left', 'Up', 'Left', 'Left', 'Down', 'Right', 'Up', 'Left']) { await page.keyboard.press('Arrow' + k); await page.waitForTimeout(150); } };
