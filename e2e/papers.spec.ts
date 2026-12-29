import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

const PDF = fileURLToPath(new URL('fixtures/paper.pdf', import.meta.url)); // 自己寫的三頁假題本，第三頁是解答

async function open(page: Page) {
  await page.goto('./#/read');
  await page.getByText('題本', { exact: true }).click();
  await page.getByLabel('匯入題本 PDF').setInputFiles(PDF);
  const room = page.getByRole('dialog', { name: '題本' });
  await expect(room.getByText('/ 3')).toBeVisible();
  return room;
}

test('匯入 PDF、作答、交卷、讀解答頁、自動對答案並換算級分', async ({ page }) => {
  page.on('dialog', (dialog) => void dialog.accept());
  const room = await open(page);
  // 真的畫出黑字
  await expect.poll(() => room.getByRole('img', { name: '第 1 頁' }).evaluate((canvas: HTMLCanvasElement) => canvas.width > 0 && canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data.some((value, index) => index % 4 === 0 && value < 100))).toBe(true);
  await room.getByRole('button', { name: '開始作答' }).click();
  await room.getByRole('button', { name: /^閱讀/ }).click();
  await expect(room.getByRole('timer')).toHaveText(/^(60:00|59:5\d)$/);
  await room.getByLabel('第 1 題', { exact: true }).fill('f');
  await page.keyboard.press('Enter');
  await expect(room.getByLabel('第 2 題', { exact: true })).toBeFocused();
  await room.getByLabel('第 2 題', { exact: true }).fill('false');
  await room.getByLabel('第 21 題', { exact: true }).fill('D');
  await room.getByLabel('第 22 題', { exact: true }).fill('b');

  // 重新整理，答案和時間都在
  await page.reload();
  await page.getByRole('button', { name: /^paper/ }).click();
  await expect(room.getByLabel('第 1 題', { exact: true })).toHaveValue('f');

  await room.getByRole('button', { name: '交卷' }).click();
  await room.getByRole('spinbutton', { name: '頁碼' }).fill('3');
  await room.getByRole('spinbutton', { name: '頁碼' }).press('Enter');
  await room.getByRole('button', { name: '讀第 3 頁的解答' }).click();
  await expect(room.getByRole('status')).toContainText('讀到 40 題的解答');
  await expect(room.getByText('閱讀　3 / 40，約 5 分以下')).toBeVisible();
  await room.getByRole('button', { name: '第 2 題錯，改判' }).click();
  await expect(room.getByText('閱讀　4 / 40，約 5 分以下')).toBeVisible();
  await room.getByRole('button', { name: '關閉' }).click();
  await expect(page.getByRole('button', { name: /^paper/ })).toContainText('4 / 40');
});

test('時間到自動交卷', async ({ page }) => {
  await page.clock.install({ time: new Date(2027, 0, 5, 9) });
  const room = await open(page);
  await room.getByRole('button', { name: '開始作答' }).click();
  await room.getByRole('button', { name: /^聽力/ }).click();
  await expect(room.getByRole('timer')).toBeVisible();
  await page.clock.fastForward('33:00');
  await expect(room.getByRole('status')).toHaveText('聽力　還沒對答案');
  await expect(room.getByLabel('第 1 題', { exact: true })).not.toBeEditable();
});

test('不是 PDF 的檔案說清楚，題本可以刪除', async ({ page }) => {
  page.on('dialog', (dialog) => void dialog.accept());
  const room = await open(page);
  await room.getByRole('button', { name: '關閉' }).click();
  await page.getByLabel('匯入題本 PDF').setInputFiles({ name: 'a.pdf', mimeType: 'application/pdf', buffer: Buffer.from('hello') });
  await expect(page.getByRole('alert')).toContainText('不是 PDF');
  await page.getByRole('button', { name: '刪除 paper' }).click();
  await expect(page.getByRole('button', { name: /^paper/ })).toHaveCount(0);
});

test('連續很快填好幾題、馬上重新整理，一題都不會掉', async ({ page }) => {
  const room = await open(page);
  await room.getByRole('button', { name: '開始作答' }).click();
  await room.getByRole('button', { name: /^閱讀/ }).click();
  await room.getByLabel('第 1 題', { exact: true }).waitFor();
  // 同一瞬間填完，畫面來不及重畫
  await page.evaluate(() => {
    for (const input of [...document.querySelectorAll<HTMLInputElement>('.answers li input')].slice(0, 5)) {
      input.value = 'a';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    location.reload();
  });
  await page.getByRole('button', { name: /^paper/ }).click();
  for (const question of [1, 2, 3, 4, 5]) await expect(room.getByLabel(`第 ${question} 題`, { exact: true })).toHaveValue('a');
});
