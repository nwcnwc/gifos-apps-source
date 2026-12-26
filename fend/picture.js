// Units, fractions and dice.
module.exports = async (frame, page, ui) => { for (const l of ['1 ft to cm', '5 kg in lb', '100 C to F', 'sqrt(2)', '3/4 + 1/8', '60 mph to km/h', '(1920 * 1080) to million', 'roll 4d6']) { await frame.fill('#input', l); await frame.click('#go'); await ui.wait(250); } };
