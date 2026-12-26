// The sample score, playing.
module.exports = async (frame, page, ui) => { await ui.press(/^Play/); await ui.wait(6000); };
