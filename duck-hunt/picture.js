// The first wave, both ducks up.
module.exports = async (frame, page, ui) => { await ui.press(/^Play/); await ui.wait(700); await ui.shot('otter'); await ui.wait(4300); };
