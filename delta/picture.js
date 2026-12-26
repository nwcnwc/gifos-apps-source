// Into the first wave, firing.
module.exports = async (frame, page, ui) => { await ui.tap(600, 420); for (let i = 0; i < 12; i++) await ui.keys('Space ' + (i % 3 ? 'ArrowUp' : 'ArrowRight'), 110); };
