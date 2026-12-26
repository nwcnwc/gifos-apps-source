// The example world.
module.exports = async (frame, page, ui) => { await ui.tap(600, 300); await ui.keys('ArrowUp ArrowLeft ArrowLeft', 250); await ui.wait(500); };
