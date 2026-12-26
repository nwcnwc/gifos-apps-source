// The packed example: a request with its headers.
module.exports = async (f, page, ui) => { await f.getByText('httpbin post', { exact: true }).first().click(); await ui.press(/^Body$/); await ui.wait(800); };
