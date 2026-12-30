import { expect, test, type Locator, type Page } from '@playwright/test';
import { tapWord } from './tap';

test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('prefs', JSON.stringify({ shelf: 'mine', ...JSON.parse(localStorage.getItem('prefs') ?? '{}') }))));

async function open(page: Page) {
  await page.goto('./#/read');
  await page.getByRole('button', { name: /^Why cities/ }).click();
  const reader = page.getByRole('dialog', { name: '閱讀' });
  // evaluate 不會重試，文章從資料庫讀出來才能反白
  await expect(reader.locator('[data-block="1"]')).toBeVisible();
  return reader;
}
/** 反白：從某段開頭，到某段的第幾個字元。 */
const select = (reader: Locator, from: number, to: number, length: number) =>
  reader.evaluate((root, [first, last, count]) => {
    const spans = [...root.querySelectorAll<HTMLElement>(`[data-block="${last}"] [data-start]`)];
    const end = spans.findLast((span) => Number(span.dataset.start) < count!)!;
    getSelection()!.setBaseAndExtent(root.querySelector(`[data-block="${first}"] [data-start="0"]`)!.firstChild!, 0, end.firstChild!, count! - Number(end.dataset.start));
  }, [from, to, length]);

test('反白一段：挑顏色、寫筆記，重開還在，清單可以跳過去', async ({ page }) => {
  const reader = await open(page);
  await select(reader, 1, 1, 12);
  await reader.getByRole('region', { name: '畫線' }).getByRole('button', { name: '畫綠色' }).click();
  const quote = (await reader.locator('.line-quote').textContent())!;
  await reader.getByRole('textbox', { name: '筆記' }).fill('開頭這句寫得好');
  await page.reload();
  await page.getByRole('button', { name: /^Why cities/ }).click();
  await expect(reader.locator('.page [data-line="2"]').first()).toBeVisible();
  await reader.getByRole('button', { name: '筆記 1' }).click();
  const list = reader.getByRole('region', { name: '畫線和筆記' });
  await expect(list).toContainText('開頭這句寫得好');
  await list.getByRole('button', { name: new RegExp(quote.slice(0, 8)) }).click();
  await expect(reader.getByRole('textbox', { name: '筆記' })).toHaveValue('開頭這句寫得好');
  await reader.getByRole('button', { name: '擦掉' }).click();
  await expect(reader.locator('.page [data-line]')).toHaveCount(0);
  await expect(reader.getByRole('button', { name: '筆記', exact: true })).toBeVisible();
});

test('跨段反白，一段畫一條', async ({ page }) => {
  const reader = await open(page);
  await select(reader, 1, 2, 6);
  await reader.getByRole('button', { name: '畫黃色' }).click();
  await expect(reader.getByRole('button', { name: '筆記 2' })).toBeVisible();
});

test('點字之後把整句畫起來，再換顏色', async ({ page }) => {
  const reader = await open(page);
  await tapWord(reader, 'dismissed');
  const sheet = reader.getByRole('region', { name: '單字解釋' });
  const more = sheet.getByText('更多', { exact: true });
  if (await more.isVisible()) await more.click();
  await sheet.getByRole('button', { name: '畫粉紅色' }).click();
  await expect(reader.locator('.page [data-line="3"]').first()).toBeVisible();
  await sheet.getByRole('button', { name: '畫黃色' }).click();
  await expect(sheet.getByRole('button', { name: '畫黃色' })).toHaveAttribute('aria-pressed', 'true');
  await expect(reader.locator('.page [data-line="3"]')).toHaveCount(0);
  await expect(reader.getByRole('button', { name: '筆記 1' })).toBeVisible();
});

test('字體大小、行距、字型、上色等級會記住', async ({ page }) => {
  const reader = await open(page);
  const look = () => reader.locator('article').evaluate((article) => {
    const { fontSize, lineHeight, fontFamily } = getComputedStyle(article);
    return { size: parseFloat(fontSize), gap: parseFloat(lineHeight) / parseFloat(fontSize), family: fontFamily };
  });
  const before = await look();
  await expect(reader.locator('[data-word="B2"]').first()).toBeAttached();
  await reader.getByText('調整').click();
  await reader.getByRole('button', { name: '字大一點' }).click();
  await reader.getByText('鬆', { exact: true }).click();
  await reader.getByRole('switch', { name: '黑體字' }).check();
  await reader.getByRole('group', { name: '從哪一級開始' }).getByText('C1', { exact: true }).click();
  await expect(reader.locator('[data-word="B2"]')).toHaveCount(1); // 只剩「調整」裡的圖例
  await page.reload();
  await page.getByRole('button', { name: /^Why cities/ }).click();
  const after = await look();
  expect(after.size).toBeGreaterThan(before.size);
  expect(after.gap).toBeGreaterThan(before.gap);
  expect(after.family).not.toBe(before.family);
});
