// Two moves each.
module.exports = async (frame, page, ui) => { await ui.press(/Start game/); for (const i of [4, 2, 3]) { await frame.locator('.cell').nth(i).click({ timeout: 700 }).catch(() => {}); await ui.wait(1300); if (i === 2) break; } };
