// A tune being written.
module.exports = async (frame, page, ui) => { for (const [i, y] of [[0, 330], [1, 290], [2, 250], [3, 290], [4, 210], [5, 250], [6, 170], [7, 210]]) await ui.drag(40 + i * 118, y, 120 + i * 118, y); await ui.press(/^Play/); await ui.wait(700); };
