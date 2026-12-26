// The break.
module.exports = async (frame, page, ui) => { await ui.press(/Two on this/); await ui.wait(700); await ui.drag(998, 334, 700, 330); await ui.wait(700); };
