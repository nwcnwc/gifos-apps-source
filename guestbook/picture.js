// Four lines on the wall.
module.exports = async (f, page, ui) => { for (const t of ['Lovely evening, thank you for having us', 'The cake recipe, please!', 'Best garden in the street', 'See you all in the spring']) { await f.fill('#msg', t); await ui.press('Sign'); await ui.wait(700); } };
