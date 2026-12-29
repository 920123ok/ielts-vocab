import { expect, test } from '@playwright/test';

test('換配色和排版，重開還在', async ({ page }) => {
  await page.goto('./#/settings');
  const before = await page.locator('.shell').evaluate((shell) => getComputedStyle(shell).backgroundColor);
  await page.getByText('夜讀').click();
  await page.getByText(/^報章/).click();
  await expect(page.locator('.shell')).not.toHaveCSS('background-color', before);
  await expect(page.getByRole('group', { name: '明暗' })).toHaveCount(0);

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
