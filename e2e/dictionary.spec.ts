import { expect, test } from '@playwright/test';

test('單字卡點開字典：有解釋和例句，點字典不會把卡翻回去', async ({ page }) => {
  await page.goto('./#/cards');
  await page.getByPlaceholder('搜尋英文、中文或同義詞').fill('mitigate');
  await page.getByRole('button', { name: /mitigate/ }).last().click();
  const viewer = page.getByRole('dialog', { name: '單字卡' });
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await viewer.getByRole('button', { name: /^看解釋/ }).click();
  const card = viewer.locator('.slider:not(.copy)');
  await expect(card.locator('.turning')).toHaveCount(0);
  expect(requests.filter((url) => url.includes('/dictionary/'))).toEqual([]); // 點開才抓
  await card.getByText('英英字典').click();
  await expect(card.locator('.dictionary li').first()).toContainText(/lessen/);
  await card.locator('.dictionary li').first().click();
  await expect(card.locator('.face')).toHaveAttribute('data-open', 'true');
});

test('閱讀時查字典；片語查不到就分開查', async ({ page }) => {
  await page.goto('./#/read');
  await page.getByText('我的書').click();
  await page.getByRole('button', { name: /^Why cities/ }).click();
  const reader = page.getByRole('dialog', { name: '閱讀' });
  const box = await reader.locator('[data-block]').nth(2).evaluate((block) => {
    const text = 'longer walks';
    for (const span of block.querySelectorAll('[data-start]')) {
      const at = span.textContent!.indexOf(text);
      if (at < 0) continue;
      const range = document.createRange();
      range.setStart(span.firstChild!, at);
      range.setEnd(span.firstChild!, at + 6);
      const { x, y, width, height } = range.getBoundingClientRect();
      return { x: x + width / 2, y: y + height / 2 };
    }
    return null;
  });
  await page.mouse.click(box!.x, box!.y);
  const sheet = reader.getByRole('region', { name: '單字解釋' });
  const more = sheet.getByText('更多', { exact: true });
  if (await more.isVisible()) await more.click();
  await sheet.getByRole('button', { name: 'walks', exact: true }).click();
  await expect(sheet.locator('.dictionary')).toContainText(/walking|foot/);
});

test('畫筆：點一下畫一句，換波浪線畫整段，點畫過的地方寫註記，重開還在', async ({ page }) => {
  await page.goto('./#/read');
  await page.getByText('我的書').click();
  const open = () => page.getByRole('button', { name: /^Why cities/ }).click();
  await open();
  const reader = page.getByRole('dialog', { name: '閱讀' });
  await reader.getByRole('button', { name: '畫筆' }).click();
  await reader.locator('[data-block="1"] [data-start]').first().click({ position: { x: 20, y: 10 } });
  await expect(reader.locator('[data-block="1"] [data-shape="mark"]')).not.toHaveCount(0);
  await expect(reader.getByRole('region', { name: '單字解釋' })).toHaveCount(0);
  const colour = () => reader.locator('[data-block="1"] [data-shape="mark"]').first().evaluate((line) => getComputedStyle(line).backgroundImage);
  const strong = await colour();
  await reader.getByRole('group', { name: '濃淡' }).getByRole('button', { name: '淡', exact: true }).click();
  expect(await colour()).not.toBe(strong);
  await reader.getByRole('button', { name: '波浪線' }).click();
  await reader.getByRole('button', { name: '整段' }).click();
  const block = reader.locator('[data-block="2"]');
  await block.locator('[data-start]').first().click({ position: { x: 20, y: 10 } });
  await expect.poll(() => block.locator('[data-start]').evaluateAll((spans) => spans.every((span) => (span as HTMLElement).dataset.shape === 'wave'))).toBe(true);
  await block.locator('[data-start]').first().click({ position: { x: 20, y: 10 } });
  await reader.getByLabel('筆記', { exact: true }).fill('住戶的反應');
  await expect(block.locator('[data-noted]')).toHaveCount(1);
  await reader.getByRole('button', { name: '關閉' }).click();
  await open();
  await expect(block.locator('[data-noted]')).toHaveCount(1);
  await expect(reader.locator('[data-shape="wave"]').first()).toBeVisible();
});

test('電腦的選單在左邊、筆記固定在右邊；手機的選單在下面', async ({ page, isMobile }) => {
  await page.goto('./#/cards');
  const nav = (await page.getByRole('navigation', { name: '主選單' }).boundingBox())!;
  const main = (await page.locator('main').boundingBox())!;
  if (isMobile) expect(nav.width).toBeGreaterThan(300);
  else expect(nav.x + nav.width).toBeLessThanOrEqual(main.x + 1);
  await page.goto('./#/read');
  await page.getByText('我的書').click();
  await page.getByRole('button', { name: /^Why cities/ }).click();
  await expect(page.getByRole('region', { name: '畫線和筆記' })).toHaveCount(isMobile ? 0 : 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
