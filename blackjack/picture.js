// Cards are dealt; dealt again until the hand is worth thinking about.
module.exports = async (f, page, ui) => { for (let i = 0; i < 12; i++) { await ui.press(/^Deal/); await ui.wait(2500); if (await f.locator('button:visible', { hasText: /^Hit/ }).count()) { await ui.press(/^Hit/); await ui.wait(1500); if (await f.locator('button:visible', { hasText: /^Hit/ }).count()) return; } } };
