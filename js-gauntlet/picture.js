// The archer in Dungeon Seven, monsters coming, an arrow in the air.
module.exports = async (frame, page, ui) => { await ui.tap(500, 400); await ui.keys('4', 1800); await frame.evaluate(() => { if (game.current === 'help') game.resume(); game.load(14); }); await ui.wait(2600); await ui.hold('ArrowLeft', 500); await page.keyboard.down('Space'); await ui.wait(650); };
