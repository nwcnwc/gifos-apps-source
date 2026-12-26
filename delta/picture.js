// Flying up and down, firing, until a wave and the ice walls are both on the screen.
module.exports = async (frame, page, ui) => { await ui.tap(600, 420); await ui.wait(2500); await page.keyboard.down('Space');
  const full = () => frame.evaluate(() => !player.dead && aliens.aliens.filter((a) => !a.pending && !a.dead && !a.escaped && a.x > 250 && a.x < 980).length > 5 && rocks.rocks.filter((r) => r.enabled && r.x > 100 && r.x < 850).length > 1);
  for (let i = 0; i < 90 && !(await full()); i++) await ui.hold(['ArrowDown', 'ArrowUp'][(i >> 1) % 2], 260); };
