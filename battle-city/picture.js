// The first stage.
module.exports = async (frame, page, ui) => { await ui.tap(600, 420); await ui.keys('Space ArrowRight ArrowUp ArrowLeft ArrowUp ArrowRight Space', 300); await ui.wait(1200); };
