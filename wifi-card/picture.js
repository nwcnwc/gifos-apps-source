// A card for the fridge.
module.exports = async (frame, page, ui) => { await frame.fill('#ssid', 'Lakeside Guests'); await frame.fill('#password', 'paddle-and-tea'); await ui.wait(500); };
