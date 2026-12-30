import { expect, test } from '@playwright/test';

test('五個分頁都能切換', async ({ page }) => {
  await page.goto('./');
  for (const name of ['讀寫', '卡片', '統計', '設定']) {
    await page.getByRole('link', { name }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  }
});

test('斷網後重新開啟，仍然可以複習', async ({ page, context }) => {
  await page.goto('./#/settings');
  await expect(page.getByText('可以離線使用')).toBeVisible();
  await context.setOffline(true);
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto('./');
  await expect(reopened.getByRole('heading', { level: 1 })).toHaveText('今天有 20 張卡');
  await reopened.getByRole('button', { name: '開始複習' }).click();
  await reopened.getByRole('button', { name: '看答案' }).click();
  await reopened.getByRole('button', { name: /^記得/ }).click();
  await expect(reopened.getByText('還剩 19 張')).toBeVisible();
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

test('每一頁都不會比螢幕寬', async ({ page }) => {
  for (const tab of ['', 'read', 'cards', 'stats', 'settings']) {
    await page.goto(`./#/${tab}`);
    await page.getByRole('heading', { level: 1 }).waitFor();
    if (tab === 'read') await page.getByText('我的書', { exact: true }).click();
    if (tab === 'settings') await page.getByRole('heading', { name: '備份' }).waitFor();
    if (tab === 'cards') await page.getByRole('list', { name: '主題進度' }).waitFor();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), tab).toBeLessThanOrEqual(page.viewportSize()!.width);
  }
});

test('剛打開就換頁，畫面跟得上', async ({ page }) => {
  // 第一次畫出選單的那一刻就換頁
  await page.addInitScript(() => {
    new MutationObserver((_, observer) => {
      if (!document.querySelector('nav')) return;
      observer.disconnect();
      location.hash = '#/read';
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto('./#/stats');
  await expect(page).toHaveURL(/#\/read$/);
  await expect(page.getByRole('link', { name: '讀寫' })).toHaveAttribute('aria-current', 'page');
});
