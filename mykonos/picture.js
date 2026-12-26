// On the island.
module.exports = async (frame, page, ui) => { await frame.click('#btnWalk'); await ui.wait(2500); await ui.hold('w', 700); await ui.wait(400); };
