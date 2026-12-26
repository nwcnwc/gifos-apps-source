// Down the slope at speed, between the firs, upright and moving.
module.exports = async (frame, page, ui) => { await ui.tap(600, 420); const m = () => frame.evaluate(() => parseFloat(document.getElementById('meters').textContent)); let last = 0;
  for (let i = 0; i < 80; i++) { await ui.move(560 + (i % 3) * 60, 650); await ui.wait(250); const d = await m(), v = d - last; last = d; if (d > 70 && v > 1.5 && i % 3 !== 1) return; } throw new Error('never at speed'); };
