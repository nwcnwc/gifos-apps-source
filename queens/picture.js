// A few queens placed.
module.exports = async (frame, page, ui) => { await ui.press(/Play level 1/); await ui.wait(700); const c = frame.locator('.cell'); for (const i of [1, 12, 20]) for (let k = 0; k < 2; k++) await c.nth(i).click(); await ui.wait(300); };
