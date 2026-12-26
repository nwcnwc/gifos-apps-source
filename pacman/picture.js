// The first maze under way.
module.exports = async (frame, page, ui) => { await ui.tap(600, 420); await ui.keys('Enter', 1600); for (const k of ['ArrowLeft', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']) await ui.hold(k, 700); };
