// One stroke drawn.
module.exports = async (frame, page, ui) => { const p = []; for (let i = 0; i <= 60; i++) p.push(600 + (40 + i * 3) * Math.cos(i / 4.5), 350 + (30 + i * 2.6) * Math.sin(i / 4.5)); await ui.drag(...p); };
