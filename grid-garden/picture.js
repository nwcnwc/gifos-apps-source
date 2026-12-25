// Level 16, half solved.
module.exports = async (frame, page) => { await frame.click('#level-indicator'); await frame.click('.level-marker[data-level="15"]'); await frame.locator('#code').pressSequentially('grid-row-start: 1;', { delay: 20 }); await page.waitForTimeout(1200); };
