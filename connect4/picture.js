// Half a game: both colours are played by hand.
module.exports = async (f, page, ui) => { const c = f.locator('button.col'); for (const i of [3, 3, 2, 4, 4, 2, 3, 5, 1, 3, 4]) { await c.nth(i).click(); await ui.wait(700); } };
