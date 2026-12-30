import { expect, test, type Page } from '@playwright/test';
import { tapWord } from './tap';

const base = { added: '2026-12-29', topic: '健康', pic: 'bed', score: 0.5, words: 600 };
const entries = [
  { ...base, id: 'fym-1', source: 'fym', title: 'Why We Sleep', titleZh: '我們為什麼要睡覺', date: '2026-02-01', tier: 1, zh: true },
  { ...base, id: 'voa-1', source: 'voa', title: 'A Walk by the River', date: '2020-05-01', tier: 1, topic: '環境', score: 0.2 },
  { ...base, id: 'horizon-1', source: 'horizon', title: 'Batteries of Tomorrow', date: '2026-03-01', tier: 3 },
];
const article = {
  ...entries[0],
  authors: 'Ann Lee, Bo Wu, Cy Hu, Di Fo, Ed Go',
  url: 'https://kids.frontiersin.org/articles/1',
  blocks: [
    { kind: 'heading', text: 'The Tired Brain', zh: '疲倦的大腦' },
    { kind: 'text', text: 'Every neuron needs rest. Sleep shows remarkable resilience.', zh: '每個神經元都需要休息。' },
  ],
  glossary: [{ term: 'Neuron', en: 'A cell that carries signals.', zh: '傳遞訊號的細胞。' }],
};

test.describe('固定的文章', () => {
  // service worker 會繞過 page.route，這一組不需要它
  test.use({ serviceWorkers: 'block' });

  async function open(page: Page) {
    await page.route('**/library/index.json', (route) => route.fulfill({ json: { updated: '2026-12-29', articles: entries } }));
    await page.route('**/library/fym-1.json', (route) => route.fulfill({ json: article }));
    await page.goto('./#/read');
  }

  test('依難度、主題和中文挑文章，重開後記得選擇', async ({ page }) => {
    await open(page);
    const titles = page.locator('.article-row .word');
    await expect(titles).toHaveText(['Why We Sleep', 'A Walk by the River']);
    await page.getByLabel('排序').selectOption('由易到難');
    await expect(titles).toHaveText(['A Walk by the River', 'Why We Sleep']);
    await page.getByLabel('有中文').check();
    await expect(titles).toHaveText(['Why We Sleep']);
    await page.getByLabel('有中文').uncheck();
    await page.getByText('挑戰', { exact: true }).click();
    await expect(titles).toHaveText(['Batteries of Tomorrow']);
    await page.reload();
    await expect(titles).toHaveText(['Batteries of Tomorrow']);
    await page.getByText('經濟', { exact: true }).click();
    await expect(page.getByText('沒有符合的文章')).toBeVisible();
  });

  test('難字分級上色、作者的解釋、中文對照、出處；讀完有記號，斷線也能再讀', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: /^Why We Sleep/ }).click();
    const reader = page.getByRole('dialog', { name: '閱讀' });
    await expect(reader.locator('[data-block] [data-word]').first()).toBeVisible();
    await expect(reader.locator('.masthead')).toContainText('Ann Lee, Bo Wu, Cy Hu 等 5 人');
    await expect(reader.locator('.credit')).toContainText('Ed Go');
    await expect(reader.getByRole('link', { name: 'CC BY 4.0' })).toHaveAttribute('href', /creativecommons/);

    await tapWord(reader, 'neuron');
    const sheet = reader.getByRole('region', { name: '單字解釋' });
    await expect(sheet).toContainText('傳遞訊號的細胞。');
    await expect(sheet).toContainText('A cell that carries signals.');
    await sheet.getByRole('button', { name: '收起' }).click();

    await expect(reader.getByText('每個神經元都需要休息。')).toHaveCount(0);
    await reader.getByRole('button', { name: '這段的中文' }).last().click();
    await expect(reader.getByText('每個神經元都需要休息。')).toBeVisible();
    await expect(reader.getByText('疲倦的大腦')).toHaveCount(0);
    await reader.getByText('調整').click();
    await reader.getByRole('switch', { name: '每段都顯示中文' }).check();
    await expect(reader.getByText('疲倦的大腦')).toBeVisible();
    await reader.getByRole('switch', { name: /難字上色/ }).uncheck();
    await expect(reader.locator('[data-block] [data-word]')).toHaveCount(0);
    await page.waitForTimeout(700); // 停下來 0.4 秒後才記錄讀到哪裡

    await page.unroute('**/library/fym-1.json');
    await page.route('**/library/fym-1.json', (route) => route.abort());
    await reader.getByRole('button', { name: '關閉' }).click();
    await expect(page.getByRole('button', { name: /^Why We Sleep.*讀完了/ })).toBeVisible();
    await page.getByRole('button', { name: /^Why We Sleep/ }).click();
    await expect(reader.getByRole('heading', { name: 'The Tired Brain' })).toBeVisible();
    await reader.getByRole('button', { name: '關閉' }).click();

    await page.getByRole('button', { name: /^A Walk/ }).click();
    await expect(page.getByRole('alert')).toContainText('連上網路後再打開');
    await page.getByText('我的書', { exact: true }).click();
    await expect(page.getByRole('button', { name: /^Why cities/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Why We Sleep/ })).toHaveCount(0);
  });
});

test('真的文章庫打得開，離線時目錄還在', async ({ page, context }) => {
  await page.goto('./#/read');
  await expect(page.locator('.article-row').first()).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.locator('.article-row').first().click();
  const reader = page.getByRole('dialog', { name: '閱讀' });
  await expect(reader.locator('[data-block]').nth(3)).toBeVisible();
  await reader.getByRole('button', { name: '關閉' }).click();
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.article-row').first()).toBeVisible();
});
