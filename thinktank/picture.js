// The first pieces placed.
module.exports = async (frame, page, ui) => { await ui.press(/Start game/); await ui.wait(500); for (const n of [/^Shield/, /^Tank/]) { await frame.locator('.tok').filter({ hasText: n }).first().click(); await ui.wait(250); await ui.tap(n.source.includes('Tank') ? 340 : 290, 160); await ui.wait(1700); } };
