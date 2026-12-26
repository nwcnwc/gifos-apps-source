// A field partly cleared.
module.exports = async (frame, page, ui) => { const c = frame.locator('.cell'); for (const i of [44, 0, 9, 90, 99, 55]) { await c.nth(i).click({ force: true }).catch(() => {}); await ui.wait(250); if (!/\u{1F600}|\u{1F642}/u.test(await frame.locator('.action-btn').innerText())) break; } };
