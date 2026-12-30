import { tapWord } from './tap';
import { expect, test, type Page } from '@playwright/test';

/** 答案展開時按鈕會往下滑，等停下來再點。 */
async function openChain(page: Page) {
  await page.getByRole('button', { name: '看解釋' }).click();
  await expect(page.getByRole('button', { name: '詞族' })).toBeVisible();
  await page.locator('.slider:not(.copy) .answer').evaluate((answer) => Promise.all(answer.getAnimations().map((animation) => animation.finished)));
  await page.getByRole('button', { name: '詞族' }).click();
}

test('從卡片走到同字根的字，再加入單字卡', async ({ page }) => {
  await page.goto('./#/cards');
  await page.getByRole('button', { name: /^subsidy/ }).click();
  const viewer = page.getByRole('dialog', { name: '單字卡' });
  await openChain(page);

  const chain = page.getByRole('dialog', { name: '詞族' });
  await expect(chain.locator('.breakdown')).toContainText('坐在底下撐著');
  await chain.getByRole('button', { name: /^obsess/ }).click();
  await expect(chain.locator('.sheet-word .word')).toHaveText('obsess');
  await chain.getByRole('button', { name: '加入單字卡' }).click();
  await expect(chain.getByRole('button', { name: '看這張卡' })).toBeVisible();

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

test('衍生詞', async ({ page }) => {
  await page.goto('./#/cards');
  await page.getByRole('button', { name: /^fluctuate/ }).click();
  await openChain(page);
  const chain = page.getByRole('dialog', { name: '詞族' });
  await chain.getByRole('button', { name: 'fluctuation' }).click();
  await expect(chain.getByText('fluctuate 波動')).toBeVisible();
});

test('閱讀時：手機把次要的收進「更多」，電腦攤開；詞族開在旁邊，點外面就關', async ({ page, isMobile }) => {
  await page.goto('./#/read');
  await page.getByText('我的書').click();
  await page.getByRole('button', { name: /^Why cities/ }).click();
  const reader = page.getByRole('dialog', { name: '閱讀' });
  const sheet = reader.getByRole('region', { name: '單字解釋' });
  const open = async (word: string) => {
    await reader.locator('[data-start]').filter({ hasText: word }).first().evaluate((element) => element.scrollIntoView({ block: 'start' }));
    await tapWord(reader, word);
    await expect(sheet.locator('.word')).toHaveText(word);
    if (!isMobile) return;
    await expect(sheet.locator('.dictionary')).toBeHidden();
    await sheet.getByText('更多', { exact: true }).click();
  };

  // 沒有字根的字，衍生詞直接列在面板上
  await open('absorbs');
  await expect(sheet.getByText('畫線', { exact: true })).toBeVisible();
  await expect(sheet.locator('.dictionary li').first()).toBeVisible();
  await expect(sheet.locator('.chain-inline .chips > *').first()).toBeVisible();

  await open('mitigate');
  await sheet.getByRole('button', { name: /^詞族/ }).click();
  const chain = page.getByRole('dialog', { name: '詞族' });
  await expect(chain.getByRole('heading', { name: '字根' })).toBeVisible();
  if (isMobile) return;
  expect((await chain.boundingBox())!.x).toBeGreaterThan(800);
  await page.mouse.click(300, 400);
  await expect(chain).toBeHidden();
  await expect(sheet).toBeVisible();
});
