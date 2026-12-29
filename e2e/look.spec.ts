import { expect, test } from '@playwright/test';

test('換配色和排版，重開還在', async ({ page }) => {
  await page.goto('./#/settings');
  const before = await page.locator('.shell').evaluate((shell) => getComputedStyle(shell).backgroundColor);
  await page.getByText('夜讀').click();
  await page.getByText(/^報章/).click();
  await page.getByRole('group', { name: '明暗' }).getByText('暗', { exact: true }).click();
  await expect(page.locator('.shell')).not.toHaveCSS('background-color', before);

  await page.goto('./#/cards');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
  await page.getByRole('button', { name: /^infrastructure/ }).click();
  // 圖在右上，單字靠左
  const [picture, word, face] = await Promise.all(['.face .art', '.headword', '.face'].map((part) => page.locator(part).boundingBox()));
  expect(picture!.x).toBeGreaterThan(face!.x + face!.width / 2);
  expect(picture!.y).toBeLessThan(word!.y);
  expect(word!.x).toBeLessThan(face!.x + 40);
});

test('疊卡：評分後翻完的卡甩出去，下一張接上', async ({ page }) => {
  await page.goto('./#/settings');
  await page.getByText(/^疊卡/).click();
  await page.goto('./');
  await page.getByRole('button', { name: '開始複習' }).click();
  const review = page.getByRole('dialog', { name: '每日複習' });
  const first = await review.locator('.slider:not(.copy) .headword').textContent();
  await review.getByRole('button', { name: '看答案' }).click();
  await page.evaluate(() => {
    const seen = new MutationObserver(() => document.querySelector('.tossed') && Object.assign(window, { tossed: document.querySelector('.tossed .headword')!.textContent }));
    seen.observe(document.body, { childList: true, subtree: true });
  });
  await review.getByRole('button', { name: /^記得/ }).click();
  await expect(review.locator('.slider:not(.copy) .headword')).not.toHaveText(first!);
  await expect(review.locator('.tossed')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { tossed: string }).tossed)).toBe(first);
});

test('開關燈：深色模式的手機按一下就是白底，再按變暗，再按回自動', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./#/settings');
  await page.getByText('夜讀').click();
  await page.goto('./#/today');
  const shell = page.locator('.shell');
  const lamp = page.getByRole('button', { name: /^明暗/ });
  await expect(lamp).toHaveText('自動');
  await expect(shell).toHaveCSS('background-color', 'rgb(42, 30, 51)');
  await lamp.click();
  await expect(shell).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await page.reload();
  await expect(shell).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await lamp.click();
  await expect(lamp).toHaveText('暗');
  await expect(shell).toHaveCSS('background-color', 'rgb(42, 30, 51)');
  await lamp.click();
  await expect(lamp).toHaveText('自動');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(shell).toHaveCSS('background-color', 'rgb(255, 255, 255)');
});
