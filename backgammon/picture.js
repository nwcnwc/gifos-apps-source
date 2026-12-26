// A game begun, the dice thrown.
module.exports = async (frame, page, ui) => { await ui.press(/Start game/); await ui.wait(900); await ui.press(/Roll/); await ui.wait(1500); };
