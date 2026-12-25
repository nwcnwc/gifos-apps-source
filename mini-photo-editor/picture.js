// A drawn evening landscape is opened the way a person opens a photo, and made a little brighter.
module.exports = async (frame, page) => {
  const png = await page.evaluate(async () => { const c = new OffscreenCanvas(900, 600), x = c.getContext('2d'); let g = x.createLinearGradient(0, 0, 0, 380); g.addColorStop(0, '#5b8fd0'); g.addColorStop(1, '#f6c89a'); x.fillStyle = g; x.fillRect(0, 0, 900, 600); x.fillStyle = '#ffe9b0'; x.beginPath(); x.arc(640, 250, 46, 0, 7); x.fill();
    for (const [y, h, col] of [[380, 90, '#6d7fa6'], [430, 70, '#4c6a72'], [500, 40, '#2f4a3a']]) { x.fillStyle = col; x.beginPath(); x.moveTo(0, 600); for (let i = 0; i <= 900; i += 6) x.lineTo(i, y - h * Math.abs(Math.sin(i / 137 + y)) * 0.8); x.lineTo(900, 600); x.fill(); } return Array.from(new Uint8Array(await (await c.convertToBlob()).arrayBuffer())); });
  await frame.setInputFiles('#open', { name: 'evening.png', mimeType: 'image/png', buffer: Buffer.from(png) }); await page.waitForTimeout(2500);
  await frame.evaluate(() => { const e = document.getElementById('brightness'); e.value = '0.1'; e.dispatchEvent(new Event('input', { bubbles: true })); }); await page.waitForTimeout(800);
};
