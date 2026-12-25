// The sandbox after a few commands typed at the prompt.
module.exports = async (frame, page) => {
  await page.waitForTimeout(500); for (const t of ['Close', 'Skip', 'Start', 'Done']) { const b = frame.getByRole('button', { name: t }); if (await b.first().isVisible().catch(() => false)) { await b.first().click(); break; } }
  await frame.selectOption('#select', 'sandbox');
  for (const c of ['git commit', 'git branch feature', 'git checkout feature', 'git commit', 'git commit', 'git checkout main', 'git commit', 'git merge feature']) { await frame.fill('#cmd', c); await frame.press('#cmd', 'Enter'); await page.waitForTimeout(350); }
  await page.waitForTimeout(900);
};
