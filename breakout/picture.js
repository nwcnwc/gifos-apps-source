// The first bricks gone.
module.exports = async (frame, page, ui) => { await ui.tap(600, 600); await ui.keys('Space', 200); await ui.wait(4600); };
