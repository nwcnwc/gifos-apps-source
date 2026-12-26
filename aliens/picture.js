// A greeting, sent and saved.
module.exports = async (f, page, ui) => { for (const t of ['we come in peace', 'take me to your leader', 'nice planet, may we stay']) { await f.fill('#t', t); await ui.press('Transmit'); await ui.wait(1500); if (t[0] !== 'n') await ui.press('Save'); await ui.wait(400); } };
