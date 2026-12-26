// Down the slope.
module.exports = async (frame, page, ui) => { await ui.tap(600, 420); for (let i = 0; i < 12; i++) { await ui.move(560 + (i % 3) * 50, 650); await ui.wait(400); } };
