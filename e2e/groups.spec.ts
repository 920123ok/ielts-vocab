import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('依主題和熟悉度篩選，只複習那一組', async ({ page }) => {
  await page.goto('./#/cards');
  await page.getByRole('combobox', { name: '主題' }).selectOption('健康');
  const count = Number.parseInt((await page.getByRole('status').textContent())!, 10);
  expect(count).toBeGreaterThan(3);
  expect(count).toBeLessThan(20);
  await page.getByRole('button', { name: `複習這一組（${count} 張）` }).click();
  const review = page.getByRole('dialog', { name: '複習這一組' });
  await expect(review.getByText(`還剩 ${count} 張`)).toBeVisible();
  await review.getByRole('button', { name: '看答案' }).click();
  await review.getByRole('button', { name: /^簡單/ }).click();
  await expect(review.getByText(`還剩 ${count - 1} 張`)).toBeVisible();
  await review.getByRole('button', { name: '關閉' }).click();
  await page.getByRole('combobox', { name: '熟悉度' }).selectOption('new');
  await expect(page.getByRole('status')).toHaveText(`${count - 1} 張`);
  await page.getByRole('button', { name: '清除' }).click();
  await expect(page.getByRole('status')).toHaveText('50 張');
});

test('下載備份，到另一台還原', async ({ page, browser }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '開始複習' }).click();
  await page.getByRole('button', { name: '看答案' }).click();
  await page.getByRole('button', { name: /^記得/ }).click();
  await page.getByRole('button', { name: '關閉' }).click();
  await page.goto('./#/settings');
  await expect(page.getByText('還沒備份過')).toBeVisible();
  const waiting = page.waitForEvent('download');
  await page.getByRole('button', { name: '下載備份檔' }).click();
  const download = await waiting;
  expect(download.suggestedFilename()).toMatch(/^ielts-vocab-backup-\d{4}-\d\d-\d\d\.txt$/);
  await expect(page.getByText(/^上次備份/)).toBeVisible();
  const buffer = await readFile((await download.path())!);

  const other = await (await browser.newContext()).newPage();
  await other.goto(new URL('#/settings', page.url()).href);
  const input = other.getByLabel('從備份還原');
  await input.setInputFiles({ name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('不是備份') });
  await expect(other.getByRole('alert')).toContainText('不是單字簿的備份檔');
  await input.setInputFiles({ name: 'x.txt', mimeType: 'text/plain', buffer });
  await expect(other.getByRole('region', { name: '備份' }).getByRole('status')).toHaveText('還原好了：加入 0 張卡，更新 1 張卡的進度。');
  await other.context().close();
});

test('點主題卡只看那一類，卡上有學過幾張', async ({ page }) => {
  await page.goto('./#/cards');
  const deck = page.getByRole('list', { name: '主題進度' }).getByRole('button', { name: /教育/ });
  await expect(deck).toContainText(/0 \/ \d+/);
  await deck.click();
  await expect(page.getByRole('combobox', { name: '主題' })).toHaveValue('教育');
  await expect(page.getByRole('list', { name: '主題進度' })).toHaveCount(0);
});
