// FreeDOS at its prompt after a directory listing.
module.exports = async (frame, page) => { await page.waitForTimeout(9000); await frame.click('#screen_container'); await page.keyboard.type('dir', { delay: 90 }); await page.keyboard.press('Enter'); await page.waitForTimeout(2500); };
