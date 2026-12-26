// The puck on its way.
module.exports = async (frame, page, ui) => { await ui.tap(600, 600); await ui.drag(600, 600, 560, 520, 620, 470, 600, 420); await ui.wait(500); };
