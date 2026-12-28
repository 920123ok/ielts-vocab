import { expect, test } from '@playwright/test';

test('五個分頁都能切換', async ({ page }) => {
  await page.goto('./');
  for (const name of ['練習', '卡片', '統計', '設定']) {
    await page.getByRole('link', { name }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  }
});

test('斷網後重新開啟仍可使用', async ({ page, context }) => {
  await page.goto('./');
  await expect(page.getByText('已存進這台裝置')).toBeVisible();
  await context.setOffline(true);
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto('./');
  await expect(reopened.getByRole('heading', { level: 1 })).toHaveText('雅思單字簿');
  await expect(reopened.getByText('目前沒有網路')).toBeVisible();
});

test('manifest 的圖示和啟動網址都存在', async ({ page, request }) => {
  await page.goto('./');
  const href = await page.locator('link[rel=manifest]').getAttribute('href');
  const url = new URL(href!, page.url());
  const manifest = await (await request.get(url.href)).json();
  expect(manifest.start_url).toBe('/ielts-vocab/');
  for (const icon of manifest.icons) {
    const res = await request.get(new URL(icon.src, url).href);
    expect(res.headers()['content-type']).toBe('image/png');
  }
});

test('畫面不會左右捲動', async ({ page }) => {
  await page.goto('./');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
