// The break.
module.exports = async (frame, page, ui) => { await ui.press(/Two on this/); await ui.wait(800); await ui.drag(330, 358, 120, 345); await ui.wait(1500); };
