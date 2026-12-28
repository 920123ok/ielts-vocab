import { expect, test } from '@playwright/test';

test('搜尋、展開卡片', async ({ page }) => {
  await page.goto('./#/cards');
  await expect(page.getByRole('status')).toHaveText('50 張');
  await page.getByRole('searchbox').fill('緩和');
  await expect(page.getByRole('status')).toHaveText('1 張');
  await page.getByText('mitigate', { exact: true }).click();
  await expect(page.getByText('沿河種樹可以減輕洪水造成的損害。')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('按喇叭會用英式英文唸出單字', async ({ page }) => {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.assign(window, { spoken });
    speechSynthesis.speak = (u) => void spoken.push(`${u.lang}:${u.text}`);
    speechSynthesis.getVoices = () => [];
  });
  await page.goto('./#/cards');
  await page.getByRole('button', { name: '播放 mitigate' }).click();
  expect(await page.evaluate(() => (window as unknown as { spoken: string[] }).spoken)).toEqual(['en-GB:mitigate']);
});

test('斷網重開後卡片還在', async ({ page, context }) => {
  await page.goto('./');
  await expect(page.getByText('已存進這台裝置')).toBeVisible();
  await context.setOffline(true);
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto('./#/cards');
  await expect(reopened.getByRole('status')).toHaveText('50 張');
});
