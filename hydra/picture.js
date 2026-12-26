// The Kaleid sketch.
module.exports = async (frame, page, ui) => { await ui.press(/Close this window/); await ui.press(/^Kaleid/); await ui.wait(2500); };
