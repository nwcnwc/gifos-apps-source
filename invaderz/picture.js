// The first generation.
module.exports = async (frame, page, ui) => { await ui.tap(600, 420); for (let i = 0; i < 9; i++) await ui.keys('Space ' + (i % 4 < 2 ? 'ArrowLeft' : 'ArrowRight'), 160); };
