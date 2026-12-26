// Down the first corridor. Needs GPU=1.
module.exports = async (frame, page, ui) => { await frame.waitForFunction(() => !document.getElementById('gate-go').disabled, null, { polling: 300 }); await frame.click('#gate-go', { timeout: 90000 }); await ui.wait(3000); await ui.hold('w', 900); await page.mouse.down(); await ui.wait(90); await page.mouse.up(); };
