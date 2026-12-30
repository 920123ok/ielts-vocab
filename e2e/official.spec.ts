import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

// 自己編的四頁考題和一頁解答，官方的檔案不放進 repo
const file = (name: string) => fileURLToPath(new URL(`fixtures/${name}`, import.meta.url));
const FILES = 'https://assets.ctfassets.net/**';

test('官方考題按一下就下載、作答，交卷自動批改', async ({ page, context }, { project }) => {
  page.on('dialog', (dialog) => void dialog.accept());
  await context.route(FILES, (route) => route.fulfill({ path: file(route.request().url().includes('Answers') ? 'official-key.pdf' : 'official.pdf'), contentType: 'application/pdf', headers: { 'access-control-allow-origin': '*' } }));
  await page.goto('./#/read');
  await page.getByText('題本', { exact: true }).click();
  await page.getByRole('button', { name: /^IDP 學術閱讀 A/ }).click();
  const room = page.getByRole('dialog', { name: '題本' });
  if (project.name === 'phone') await room.getByRole('button', { name: '開始作答' }).click();
  await expect(room.getByRole('button', { name: /^聽力（/ })).toHaveCount(0);
  await room.getByRole('button', { name: /^閱讀（/ }).click();
  await room.getByLabel('第 1 題', { exact: true }).fill('river');
  await room.getByLabel('第 1 題', { exact: true }).press('Enter');
  await room.getByLabel('第 2 題', { exact: true }).fill('ng');
  await room.getByRole('button', { name: '交卷' }).click();
  await expect(room.getByText('閱讀　2 / 40，約 5 分以下')).toBeVisible();
  await room.getByRole('button', { name: '關閉' }).click();
  // 進了自己的題本，清單只剩另一份
  await expect(page.getByRole('button', { name: /^IDP 學術閱讀 A/ })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /^IDP 學術閱讀 A/ })).toContainText('2 / 40');
  await expect(page.getByRole('button', { name: /^IDP 學術閱讀 B/ })).toContainText('附解答');
});

test('連不上官方網站時說一聲，可以再按', async ({ page, context }) => {
  await context.route(FILES, (route) => route.abort());
  await page.goto('./#/read');
  await page.getByText('題本', { exact: true }).click();
  await page.getByRole('button', { name: /^IDP 學術閱讀 B/ }).click();
  await expect(page.getByText('下載不到。連上網路後再試一次。')).toBeVisible();
  await expect(page.getByRole('button', { name: /^IDP 學術閱讀 B/ })).toBeEnabled();
});
