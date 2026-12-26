// The ship among the rocks, firing.
module.exports = async (frame, page, ui) => { await ui.tap(600, 400); await ui.keys('Space', 1500); for (let i = 0; i < 6; i++) await ui.keys('Space ArrowLeft Space', 60); };
