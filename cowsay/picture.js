// A line of my own in the box.
module.exports = async (frame, page, ui) => { await frame.locator('#t').fill(''); await ui.tap(300, 70); await ui.type('Moo. Tea is at four.'); };
