// The first pads.
module.exports = async (frame, page, ui) => { await ui.press(/Level 1|Start/); await frame.waitForFunction(() => [...document.querySelectorAll('.pad')].some((p) => /lit|on|flash|active/.test(p.className.replace('pad', ''))), null, { polling: 30, timeout: 4000 }).catch(() => {}); };
