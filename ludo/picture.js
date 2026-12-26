// Counters on their way round.
module.exports = async (frame, page, ui) => { await ui.press(/this device/); for (let i = 0; i < 40; i++) { await frame.locator('#rollBtn:enabled').click({ timeout: 400 }).catch(() => {}); await ui.wait(180); for (const t of (await frame.$$('.tok:enabled')).slice(0, 4)) await t.click({ timeout: 150 }).catch(() => {}); } };
