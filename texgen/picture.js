// The Moiré recipe.
module.exports = async (frame, page, ui) => { await ui.press(/^Moir/); await ui.wait(800); };
