// The sample, ready to read.
module.exports = async (frame, page, ui) => { await page.getByRole('button', { name: 'Got it' }).click({ timeout: 3000 }).catch(() => frame.getByRole('button', { name: 'Got it' }).click({ timeout: 3000 })); await ui.wait(500); };
