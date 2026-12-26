// A code read from a picture.
module.exports = async (frame, page, ui) => { await frame.locator('input[type=file]').first().setInputFiles(ui.file('code.png')).catch(async () => { const [c] = await Promise.all([page.waitForEvent('filechooser'), frame.click('#fileBtn')]); await c.setFiles(ui.file('code.png')); }); await ui.wait(1500); };
