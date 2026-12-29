import { expect, test } from '@playwright/test';

test('加入句型卡，補空格、看用法、寫一句存起來', async ({ page }) => {
  await page.goto('./#/cards');
  await page.getByText('句型', { exact: true }).click();
  await page.getByRole('button', { name: '加入 24 張句型卡' }).click();
  await expect(page.getByRole('status')).toHaveText('24 張');
  await expect(page.getByRole('button', { name: /^加入/ })).toHaveCount(0);

  await page.getByRole('searchbox', { name: '搜尋卡片' }).fill('unless');
  await page.getByRole('button', { name: /^unless/ }).click();
  const viewer = page.getByRole('dialog', { name: '單字卡' });
  await expect(viewer.getByRole('img', { name: '空格' })).toBeVisible();
  await expect(viewer.locator('.slider:not(.copy) .cloze')).not.toContainText('unless');
  await viewer.getByRole('button', { name: '看解釋' }).click();
  await expect(viewer.locator('.slider:not(.copy) .cloze')).toContainText('unless');

  const input = viewer.getByRole('textbox', { name: '照句型寫一句英文' });
  // 打字時的空白鍵、數字、字母不會變成快捷鍵
  await input.pressSequentially('Rents rise unless 3 cities act.');
  await input.press('Enter');
  await expect(viewer.locator('.reference')).toContainText('unless the government');
  await expect(viewer.getByRole('status')).toHaveText('已存在這張卡上');

  await page.reload();
  await page.getByText('句型', { exact: true }).click();
  await page.getByRole('button', { name: /^unless/ }).click();
  await viewer.getByRole('button', { name: '看解釋' }).click();
  await expect(input).toHaveValue('Rents rise unless 3 cities act.');
});

test('只用鍵盤複習：Enter 開始、看答案、記得，Z 復原', async ({ page }) => {
  await page.goto('./#/today');
  await expect(page.getByRole('button', { name: '開始複習' })).toBeVisible();
  await page.keyboard.press('Enter');
  const review = page.getByRole('dialog', { name: '每日複習' });
  const word = review.locator('.slider:not(.copy) .headword');
  const first = await word.textContent();
  await page.keyboard.press('Enter');
  await expect(review.getByRole('button', { name: /^記得/ })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(word).not.toHaveText(first!);
  await page.keyboard.press('z');
  await expect(word).toHaveText(first!);
});

test('瀏覽卡片時，Enter 看解釋再換下一張', async ({ page }) => {
  await page.goto('./#/cards');
  await page.getByRole('button', { name: /^affluent/ }).click();
  const viewer = page.getByRole('dialog', { name: '單字卡' });
  await viewer.getByRole('button', { name: '看解釋' }).click();
  await page.keyboard.press('Enter');
  await expect(viewer.locator('.slider:not(.copy) .headword')).toHaveText('alleviate');
});
