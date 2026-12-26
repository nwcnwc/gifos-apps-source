// Blocks on the hexagon.
module.exports = async (frame, page, ui) => { await ui.tap(600, 420); for (let i = 0; i < 17; i++) { await ui.keys(i % 3 ? 'ArrowLeft' : 'ArrowRight', 200); await ui.wait(800); } };
