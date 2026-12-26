// A round under way.
module.exports = async (frame, page, ui) => { for (const row of [0, 5]) { await frame.click('#rollBtn'); await ui.wait(1500); await frame.locator('.die-hit').nth(1).click(); await frame.click('#rollBtn'); await ui.wait(1500); } };
