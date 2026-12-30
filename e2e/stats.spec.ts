import { expect, test, type Page } from '@playwright/test';

const EVENING = new Date(2027, 0, 6, 20); // 週三

/** 直接寫入資料庫，模擬用了一段時間的樣子。 */
async function seed(page: Page) {
  await page.clock.setFixedTime(EVENING);
  await page.goto('./');
  await expect(page.getByRole('button', { name: '開始複習' })).toBeVisible();
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((done) => {
      const request = indexedDB.open('ielts-vocab');
      request.onsuccess = () => done(request.result);
    });
    const tx = db.transaction(['days', 'logs', 'progress'], 'readwrite');
    const day = (back: number, hour = 9) => new Date(2027, 0, 6 - back, hour);
    const two = (n: number) => String(n).padStart(2, '0');
    for (let back = 0; back < 40; back++) {
      if (back === 3) continue; // 斷一天
      const at = day(back);
      const recent = back < 30;
      tx.objectStore('days').put({ day: `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`, reading: 1200, review: 300, words: 1500, lookups: recent ? 45 : 75 });
    }
    // 每張卡：學會、到期記得；其中兩張又忘了幾次
    for (const [index, id] of ['seed-mitigate', 'seed-curriculum', 'seed-affluent'].entries()) {
      const log = (back: number, rating: number, stateBefore: string) => tx.objectStore('logs').put({ id: `${id}:${back}`, cardId: id, at: day(back, 10 + index), rating, mode: 'meaning', stateBefore });
      log(20, 3, 'new');
      log(15, 3, 'review');
      log(2, index === 0 ? 1 : 3, 'review');
    }
    const srs = { state: 'review', dueAt: day(-9), lastReviewAt: day(2), stability: 5, stabilityFast: 5, difficulty: 5, reps: 4, scheduledDays: 5, learningStep: 0 };
    tx.objectStore('progress').put({ cardId: 'seed-mitigate', introducedAt: day(20), srs: { ...srs, lapses: 3 } });
    tx.objectStore('progress').put({ cardId: 'seed-affluent', introducedAt: day(20), srs: { ...srs, stability: 90, stabilityFast: 90, lapses: 0 } });
    await new Promise((done) => (tx.oncomplete = done));
    db.close();
  });
  await page.reload();
  await page.getByRole('link', { name: '統計' }).click();
}

test('統計頁顯示今天、連續天數、記得率和閱讀變化', async ({ page }) => {
  await seed(page);
  const main = page.getByRole('main');
  await expect(main).toContainText('今天學了 25 分鐘');
  await expect(main).toContainText('連續 3 天，近 7 天 2 小時 30 分鐘，比前 7 天少 25 分鐘');
  await expect(main).toContainText('記得 5 次，共 6 次');
  await expect(main).toContainText('83%');
  await expect(main).toContainText('每 100 字查3 次前 30 天 5 次');
  await expect(main.getByRole('button', { name: /^mitigate/ })).toContainText('忘過 3 次');
});

test('熱力圖一打開就看得到今天，點格子顯示那天的內容', async ({ page }) => {
  await seed(page);
  const heatmap = page.getByRole('img', { name: '過去一年每天的學習時間' });
  await expect(heatmap.locator('[data-day="2027-01-06"]')).toBeInViewport();
  await heatmap.locator('[data-day="2027-01-04"]').click();
  await expect(page.getByText('1 月 4 日（週一）：閱讀 20 分，複習 3 次、5 分')).toBeVisible();
  await heatmap.locator('[data-day="2027-01-03"]').click();
  await expect(page.getByText('1 月 3 日（週日）：沒有紀錄')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('點長期記憶的圖，顯示那天有幾張', async ({ page }) => {
  await seed(page);
  const chart = page.getByRole('img', { name: /^長期記憶/ });
  await chart.scrollIntoViewIfNeeded();
  const box = (await chart.boundingBox())!;
  await page.mouse.click(box.x + box.width - 2, box.y + box.height / 2);
  await expect(page.getByText('1 月 6 日：2 張')).toBeVisible();
  await page.getByRole('button', { name: '我的字典' }).click();
  const book = page.getByRole('dialog', { name: '我的字典' });
  await expect(book.locator('section button')).toHaveText(['affluent']); // 還會忘的不收
  await book.getByRole('button', { name: 'affluent' }).click();
  await expect(page.getByRole('dialog', { name: '單字卡' })).toContainText('affluent');
});

test('第一次使用時說明之後會看到什麼', async ({ page }) => {
  await page.goto('./#/stats');
  await expect(page.getByText('讀一篇文章或複習幾張卡')).toBeVisible();
});

test('讀文章會記時間、字數和查字次數，放著不動不會一直算', async ({ page }) => {
  // 視窗矮一點，示範文章才捲得動
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 340 });
  await page.clock.install({ time: EVENING });
  await page.goto('./#/read');
  await page.getByText('我的書', { exact: true }).click();
  await page.getByRole('button', { name: /^Why cities/ }).click();
  const reader = page.getByRole('dialog', { name: '閱讀' });
  await reader.locator('.key').first().click();
  await page.clock.fastForward('02:00');
  await reader.locator('.page').hover();
  await page.evaluate(() => {
    Object.assign(window, { scrolled: new Promise<void>((done) => document.querySelector('.page')!.addEventListener('scroll', () => done(), { once: true })) });
  });
  await page.mouse.wheel(0, 200);
  await page.evaluate(() => (window as unknown as { scrolled: Promise<void> }).scrolled);
  await page.clock.fastForward('03:00:00');
  await reader.getByRole('button', { name: '關閉' }).click();
  await page.getByRole('link', { name: '統計' }).click();
  await expect(page.getByRole('main')).toContainText('今天學了 5 分鐘');
  await page.getByText('每天的數字').click();
  const row = page.getByRole('row').nth(1);
  await expect(row).toContainText('5 分');
  const [words, lookups] = await row.getByRole('cell').allInnerTexts().then((cells) => [Number(cells[3]), Number(cells[4])]);
  expect(words).toBeGreaterThan(20);
  expect(lookups).toBe(1);
});

test('複習會記時間；切到別的 app 時不算', async ({ page }) => {
  await page.clock.install({ time: EVENING });
  await page.goto('./');
  await page.getByRole('button', { name: '開始複習' }).click();
  const review = page.getByRole('dialog', { name: '每日複習' });
  const hide = (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  for (let i = 0; i < 3; i++) {
    await page.clock.fastForward('00:40');
    await review.getByRole('button', { name: '看答案' }).click();
    await review.getByRole('button', { name: /^記得/ }).click();
  }
  await hide(true);
  await page.clock.fastForward('30:00');
  await hide(false);
  await review.getByRole('button', { name: '關閉' }).click();
  await page.getByRole('link', { name: '統計' }).click();
  await expect(page.getByRole('main')).toContainText('今天學了 2 分鐘');
});
