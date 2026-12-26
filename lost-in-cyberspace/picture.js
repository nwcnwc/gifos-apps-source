// The hacker at a door.
module.exports = async (frame, page, ui) => { await ui.press(/HACKER/); await ui.wait(800); await frame.click('#goFwd'); await ui.wait(900); };
