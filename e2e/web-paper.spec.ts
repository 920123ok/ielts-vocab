import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const fixture = (name: string) => readFileSync(new URL(`fixtures/${name}`, import.meta.url), 'utf8');

test('在考題網站按書籤，整份帶進來作答、批改、留紀錄', async ({ page, context }, { project }) => {
  await context.route('https://ieltsonlinetests.com/**', (route) => {
    const { pathname } = new URL(route.request().url());
    return pathname.startsWith('/fake-reading') ? route.fulfill({ contentType: 'text/html', body: fixture(pathname.endsWith('/solution') ? 'site-key.html' : 'site.html') }) : route.abort();
  });
  await page.goto('./#/read');
  await page.getByText('題本', { exact: true }).click();
  await page.getByText('從考題網站帶進來').click();
  let code: string;
  if (project.name === 'phone') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.getByRole('button', { name: '複製書籤' }).click();
    await expect(page.getByRole('button', { name: '已複製' })).toBeVisible();
    code = await page.evaluate(() => navigator.clipboard.readText());
  } else code = (await page.getByRole('link', { name: '存進雅思' }).getAttribute('href'))!;
  expect(code).toMatch(/^javascript:/);

  const site = await context.newPage();
  await site.goto('https://ieltsonlinetests.com/fake-reading?mode=practice');
  const grab = async () => {
    const [app] = await Promise.all([context.waitForEvent('page'), site.evaluate(decodeURIComponent(code.slice('javascript:'.length)))]);
    app.on('dialog', (dialog) => void dialog.accept());
    return { app, room: app.getByRole('dialog', { name: '題本' }) };
  };
  const { app, room } = await grab();
  await room.getByRole('button', { name: /^開始/ }).click();
  await expect(app).toHaveURL(/#\/read$/);
  await expect(room.getByRole('timer')).toHaveText(/^(60:00|59:5\d)$/);
  await expect(room.getByText('The Paper Boats')).toBeVisible();
  if (project.name === 'phone') await room.getByText('題目', { exact: true }).click();
  await room.getByLabel('第 1 題', { exact: true }).selectOption('FALSE');
  await room.getByLabel('第 2 題', { exact: true }).fill('Spring');
  await room.getByLabel(/Teachers/).check();
  await room.getByRole('button', { name: /^Part 2/ }).click();
  await room.getByLabel(/snow/).check();
  await room.getByLabel(/ice/).check();
  await room.getByLabel(/sand/).click(); // 已經選滿兩個
  await expect(room.getByLabel(/sand/)).not.toBeChecked();

  // 重新整理，答案和時間都在
  await app.reload();
  await app.getByRole('button', { name: /^Made-up Reading Test/ }).click();
  if (project.name === 'phone') await room.getByText('題目', { exact: true }).click();
  await expect(room.getByLabel('第 2 題', { exact: true })).toHaveValue('Spring');

  await room.getByRole('button', { name: '交卷' }).click();
  await expect(room.getByRole('status')).toHaveText('閱讀　4 / 5');
  await room.getByRole('button', { name: '第 3 題錯，解答 B，改判' }).click();
  await expect(room.getByRole('status')).toHaveText('閱讀　5 / 5');
  await room.getByRole('button', { name: '關閉' }).click();
  await expect(app.getByRole('button', { name: /^Made-up Reading Test/ })).toContainText('5 / 5');
  expect(await app.evaluate(() => 'hacked' in window)).toBe(false); // 網頁的程式沒有跟進來

  // 同一份再帶一次：不會多一份，紀錄還在
  const again = await grab();
  await expect(again.room.getByRole('button', { name: /^再做一次/ })).toBeVisible();
  await expect(again.room.getByText('5 / 5')).toBeVisible();
  await again.room.getByRole('button', { name: '關閉' }).click();
  await expect(again.app.getByRole('button', { name: /^Made-up Reading Test/ })).toHaveCount(1);
});
