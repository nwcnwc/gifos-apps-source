// Lawn Mower, mowing.
module.exports = async (frame, page, ui) => { await ui.press(/Lawn Mower/); await ui.wait(3000); await ui.tap(600, 400); await ui.keys('Enter', 2000); await ui.keys('Enter', 1500); await ui.hold('ArrowRight', 1200); await ui.hold('ArrowDown', 400); await ui.hold('ArrowLeft', 900); };
