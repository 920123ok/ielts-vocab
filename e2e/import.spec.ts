import { expect, test, type Page } from '@playwright/test';

const pick = (page: Page, name: string, content: string | Buffer) =>
  page.getByLabel('選單字檔').setInputFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(content as string) });

test('匯入 CSV：先預覽再加入，已經有的不重複，重開還在', async ({ page }) => {
  await page.goto('./#/settings');
  await pick(page, '補習班單字.csv', '\uFEFF單字,中文,例句\nabate,減弱,The storm began to abate.\nmitigate,已經有的字,\n,沒有單字,\n');
  const found = page.getByRole('region', { name: '檔案裡的單字' });
  await expect(found).toContainText('可以加入 1 個字，1 個已經有，1 列');
  await expect(found).toContainText('減弱');
  await found.getByRole('button', { name: '加入 1 張卡' }).click();
  await expect(page.getByText('加入了 1 張卡。')).toBeVisible();
  await page.goto('./#/cards');
  await page.reload();
  await page.getByRole('searchbox').fill('abate');
  await page.getByRole('button', { name: /^abate/ }).click();
  await expect(page.getByRole('dialog', { name: '單字卡' })).toContainText('The storm began to abate.');
});

test('Anki 純文字：裡面的網頁程式不會執行，再匯入一次說都有了', async ({ page }) => {
  const file = '#separator:tab\n#html:true\nabate\t<img src=x onerror="document.title=\'hacked\'">減弱 &lt;img src=x onerror=document.title=1&gt;\n';
  await page.goto('./#/settings');
  await pick(page, 'deck.txt', file);
  await page.getByRole('button', { name: '加入 1 張卡' }).click();
  await pick(page, 'deck.txt', file);
  await expect(page.getByText('這些字你都有了')).toBeVisible();
  expect(await page.title()).not.toMatch(/hacked|^1$/);
});

test('不能讀的檔案會說怎麼辦', async ({ page }) => {
  await page.goto('./#/settings');
  await pick(page, 'deck.apkg', 'PK\u0003\u0004');
  await expect(page.getByRole('alert')).toContainText('純文字筆記');
  await pick(page, 'a.csv', '沒有單字');
  await expect(page.getByRole('alert')).toContainText('找不到單字');
});

test('還在存就選下一個檔案，新檔案的預覽不會被關掉', async ({ page }) => {
  await page.goto('./#/settings');
  await pick(page, 'big.csv', `word,zh\n${Array.from({ length: 4000 }, (_, i) => `zz${i.toString(36)}x,第${i}個`).join('\n')}`);
  await expect(page.getByRole('button', { name: '加入 4000 張卡' })).toBeVisible();
  await page.evaluate(() => {
    [...document.querySelectorAll('button')].find((button) => button.textContent === '加入 4000 張卡')!.click();
    const files = new DataTransfer();
    files.items.add(new File(['word,zh\nabate,減弱'], 'next.csv'));
    const input = document.querySelector<HTMLInputElement>('input[accept^=".csv"]')!;
    input.files = files.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(page.getByText('加入了 4000 張卡。')).toBeVisible();
  await expect(page.getByRole('button', { name: '加入 1 張卡' })).toBeVisible();
});
