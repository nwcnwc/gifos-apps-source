// Into the cave.
module.exports = async (frame, page, ui) => { await ui.tap(600, 420); await ui.hold('ArrowRight', 500); await ui.keys('Space', 50); await ui.hold('ArrowRight', 700); };
