// The warrior in the first room.
module.exports = async (frame, page, ui) => { await ui.tap(500, 400); await ui.keys('1', 1800); await ui.hold('ArrowRight', 500); await ui.hold('ArrowDown', 400); await ui.hold('Space', 700); };
