// The dark level, guns on.
module.exports = async (frame, page, ui) => { await ui.tap(600, 420); await ui.wait(2500); await ui.keys('Space', 500); await ui.hold('w', 800); await ui.tap(760, 300); await ui.wait(150); };
