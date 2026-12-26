// In the hall.
module.exports = async (frame, page, ui) => { await frame.evaluate(() => document.getElementById('gate-go').click()); await ui.wait(3000); await ui.hold('w', 900); await ui.wait(400); };
