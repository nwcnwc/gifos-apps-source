// On the road, at speed.
module.exports = async (frame, page, ui) => { await ui.tap(600, 400); await ui.wait(600); await ui.hold('ArrowUp', 3200); };
