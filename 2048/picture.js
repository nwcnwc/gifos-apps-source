// A board some way in.
module.exports = async (frame, page, ui) => { await ui.tap(20, 700); for (let i = 0; i < 28; i++) await ui.keys('ArrowLeft ArrowDown' + (i % 5 === 4 ? ' ArrowRight ArrowDown' : ''), 90); };
