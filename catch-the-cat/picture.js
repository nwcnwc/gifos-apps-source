// The fence closing in.
module.exports = async (frame, page, ui) => { for (const [x, y] of [[560, 330], [690, 330]]) { await ui.tap(x, y); await ui.wait(900); } };
