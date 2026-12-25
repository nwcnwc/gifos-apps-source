// The mouse goes round the picture so that the cubes pour out.
module.exports = async (frame, page) => { for (let i = 0; i < 160; i++) { await page.mouse.move(600 + 260 * Math.cos(i / 9), 430 + 170 * Math.sin(i / 7)); await page.waitForTimeout(40); } };
