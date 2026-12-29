import { expect, test, type Page } from '@playwright/test';

/** 答案展開時按鈕會往下滑，等停下來再點。 */
async function openChain(page: Page) {
  await page.getByRole('button', { name: '看解釋' }).click();
  await expect(page.getByRole('button', { name: '一串一起記' })).toBeVisible();
  await page.locator('.slider:not(.copy) .answer').evaluate((answer) => Promise.all(answer.getAnimations().map((animation) => animation.finished)));
  await page.getByRole('button', { name: '一串一起記' }).click();
}

test('從卡片走到同字根的字，再加入單字卡', async ({ page }) => {
  await page.goto('./#/cards');
  await page.getByRole('button', { name: /^subsidy/ }).click();
  const viewer = page.getByRole('dialog', { name: '單字卡' });
  await openChain(page);

  const chain = page.getByRole('dialog', { name: '一串一起記' });
  await expect(chain.locator('.breakdown')).toContainText('坐在底下撐著');
  await chain.getByRole('button', { name: /^obsess/ }).click();
  await expect(chain.locator('.sheet-word .word')).toHaveText('obsess');
  await chain.getByRole('button', { name: '加入單字卡' }).click();
  await expect(chain.getByRole('status')).toHaveText('已經在單字卡裡');

  // 字串開著時，方向鍵不會換掉底下的卡片
  await page.keyboard.press('ArrowRight');
  await chain.getByRole('button', { name: '返回 subsidy' }).click();
  await expect(chain.locator('.sheet-word .word')).toHaveText('subsidy');
  await page.keyboard.press('Escape');
  await expect(chain).toBeHidden();
  await expect(viewer.locator('.slider:not(.copy) .headword')).toHaveText('subsidy');
  await viewer.getByRole('button', { name: '關閉' }).click();

  await page.getByRole('searchbox', { name: '搜尋卡片' }).fill('obsess');
  await page.getByRole('button', { name: /^obsess/ }).click();
  await viewer.getByRole('button', { name: '看解釋' }).click();
  await expect(viewer.locator('.slider:not(.copy) .zh')).toHaveText('著迷');
  await expect(viewer.locator('.example')).toHaveCount(0);
});

test('不規則變化和詞形變化', async ({ page }) => {
  await page.goto('./#/cards');
  await page.getByRole('button', { name: /^fluctuate/ }).click();
  await openChain(page);
  const chain = page.getByRole('dialog', { name: '一串一起記' });
  await chain.getByRole('button', { name: 'fluctuation' }).click();
  await expect(chain.getByText('同一家的 fluctuate：波動')).toBeVisible();
});
