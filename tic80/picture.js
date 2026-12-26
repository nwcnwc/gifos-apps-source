// The first cartridge.
module.exports = async (frame, page, ui) => { await ui.press(/^Start/); await ui.wait(3000); };
