// The flop.
module.exports = async (frame, page, ui) => { await ui.press(/this device/); await ui.wait(1000); for (let i = 0; i < 3; i++) { await frame.locator('#callBtn:enabled').click({ timeout: 2500 }).catch(() => {}); await ui.wait(1800); } };
