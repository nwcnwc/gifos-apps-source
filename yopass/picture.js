// A secret about to be locked.
module.exports = async (frame, page, ui) => { await frame.fill('#plain', 'The spare key is under the blue pot.'); await frame.fill('#pass', 'paddle-and-tea'); await ui.wait(400); };
