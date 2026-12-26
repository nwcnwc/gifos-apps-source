// The store, a little way down.
module.exports = async ({ open, base, wait }) => { const p = await open('Ada'); await p.goto(base + '/store.html'); await wait(4000); await p.mouse.move(600, 500); await p.mouse.wheel(0, 260); await wait(2500); return p; };
