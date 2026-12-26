// A few saved prompts.
module.exports = async (f, page, ui) => { for (const t of ['A paper boat on a rain puddle, city lights in the reflection, low angle', 'Old lighthouse in the fog, one warm window, soft grain', 'A greenhouse on the moon, tomatoes on the vine, Earth above the glass']) { await f.fill('#t', t); await ui.press('Save prompt'); await ui.wait(500); } };
