// The Maze, level 4, with a small program dragged from the toolbox.
module.exports = async (frame, page) => {
  const top = (await (await page.$('#appmount iframe')).boundingBox()).y;
  const drag = async (x, y, X, Y) => { await page.mouse.move(x, y + top); await page.mouse.down(); await page.mouse.move((x + X) / 2, (y + Y) / 2 + top, { steps: 8 }); await page.mouse.move(X, Y + top, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(400); };
  await frame.click('#card-maze'); await page.waitForTimeout(1500); await frame.getByText('4', { exact: true }).first().click(); await page.waitForTimeout(1500);
  await drag(440, 73, 680, 178); await drag(440, 134, 680, 208); await drag(440, 73, 680, 240);
};
