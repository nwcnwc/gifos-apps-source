// A rally.
module.exports = async (frame, page, ui) => { await ui.tap(600, 420); await ui.keys('Space', 200); for (let i = 0; i < 6; i++) await ui.hold(i % 2 ? 'q' : 'a', 300); };
