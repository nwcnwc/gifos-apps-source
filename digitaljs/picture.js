// The 4-bit counter, running.
module.exports = async (frame, page, ui) => { await ui.press(/Play|Run/); await ui.wait(2500); };
