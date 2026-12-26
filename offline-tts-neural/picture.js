// The voice has spoken a sentence.
module.exports = async (f, page, ui) => { await f.fill('#text', 'The ferry leaves at ten. Bring a warm coat and two apples.'); await f.locator('#speak').click(); await ui.wait(15000); };
