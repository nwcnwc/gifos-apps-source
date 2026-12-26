// Notes coming down.
module.exports = async (frame, page, ui) => { await frame.locator('input[value=practice]').check(); await frame.click('#startBtn'); await ui.wait(4500); };
