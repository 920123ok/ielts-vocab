import { expect, test } from '@playwright/test';

test('一個主題：打亂著複習、整組翻、找用到這些字的文章', async ({ page }) => {
  await page.goto('./#/cards');
  await page.getByRole('combobox', { name: '主題' }).selectOption('環境');
  await expect(page.getByRole('switch', { name: '打亂順序' })).toBeChecked();
  await page.getByRole('switch', { name: '打亂順序' }).uncheck();
  const first = (await page.locator('.entries .row .word').first().textContent())!;
  await page.getByRole('button', { name: '整組翻一遍' }).click();
  const viewer = page.getByRole('dialog', { name: '單字卡' });
  await expect(viewer.locator('.slider:not(.copy) .headword')).toHaveText(first);
  await viewer.getByRole('button', { name: '關閉' }).click();

  await page.getByText('找用到這些字的文章和影片').click();
  const find = page.locator('.find');
  await expect(find.getByRole('link', { name: 'YouTube 影片' })).toHaveAttribute('href', /environment\+explained&sp=EgIoAQ/);
  await expect(find.getByRole('link', { name: 'Google 文章' })).toHaveAttribute('href', /as_q=environment&as_oq=/);
  const chosen = await find.locator('.chips').textContent();
  await find.getByRole('button', { name: '換幾個字' }).click();
  await expect(find.locator('.chips')).not.toHaveText(chosen!);
  const article = find.locator('.entry .row').first();
  await expect(article).toContainText(/用到 \d+ 個字/);
  const title = (await article.locator('.word').textContent())!;
  await article.click();
  const reader = page.getByRole('dialog', { name: '閱讀' });
  await expect(reader).toContainText(title);
  // 關掉以後再進來，不會又自己打開
  await reader.getByRole('button', { name: '關閉' }).click();
  await page.goto('./#/today');
  await page.goto('./#/read');
  await expect(page.locator('.library, .entries').first()).toBeVisible();
  await expect(reader).toHaveCount(0);
});

test('統計圖例排成一行，不蓋到刻度', async ({ page }) => {
  // 凌晨也要對：app 的一天從四點算起
  await page.clock.setFixedTime(new Date(2026, 11, 30, 1, 30));
  await page.goto('./#/stats');
  await expect(page.getByText('今天學了')).toBeVisible();
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => { const ask = indexedDB.open('ielts-vocab'); ask.onsuccess = () => resolve(ask.result); });
    const now = new Date(Date.now() - 4 * 60 * 60 * 1000);
    const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const tx = db.transaction('days', 'readwrite');
    tx.objectStore('days').put({ day, reading: 1200, review: 600, practice: 600, words: 900, lookups: 3 });
    await new Promise((resolve) => (tx.oncomplete = resolve));
  });
  await page.reload();
  await expect(page.locator('.time-key span')).toHaveText(['閱讀', '複習', '練習']);
  // 進頁面時整塊會滑進來，等動畫停了，在同一瞬間一起量
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => {}))));
  const boxes = await page.locator('.time-key span').evaluateAll((spans) => spans.map((span) => span.getBoundingClientRect().toJSON() as DOMRect));
  expect(new Set(boxes.map((box) => Math.round(box.y))).size).toBe(1);
  expect(boxes[0]!.height).toBeLessThan(30);
  // 沒有紀錄的日子不能冒出色塊
  expect((await page.locator('.columns .is-practice').first().boundingBox())!.height).toBe(0);
  const tick = await page.locator('.tick').first().boundingBox();
  expect(boxes[0]!.y + boxes[0]!.height).toBeLessThanOrEqual(tick!.y + 1);
});

test('有金鑰時，句型卡能再看例句、檢查自己寫的', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('gemini-key', 'test-key'));
  const reply = (body: object) => ({ json: { candidates: [{ content: { parts: [{ text: JSON.stringify(body) }] }, finishReason: 'STOP' }] } });
  await page.route('https://generativelanguage.googleapis.com/**', (route) => route.fulfill(reply(
    route.request().postData()!.includes('學生的句子')
      ? { good: false, fixed: 'Rents will rise unless cities act.', why: '主要子句要用 will。' }
      : { examples: [{ en: 'You will be late unless you leave now.', zh: '你現在不走就會遲到。' }] },
  )));
  await page.goto('./#/cards');
  await page.getByText('句型', { exact: true }).click();
  await page.getByRole('button', { name: '加入 24 張句型卡' }).click();
  await page.getByRole('button', { name: /^unless/ }).click();
  const viewer = page.getByRole('dialog', { name: '單字卡' });
  await viewer.getByRole('button', { name: '看解釋' }).click();
  await viewer.getByRole('button', { name: '再看三個例句' }).click();
  await expect(viewer).toContainText('unless you leave now');
  await expect(viewer.getByRole('button', { name: '播放這句' })).toBeVisible();
  await viewer.getByRole('textbox', { name: '照句型寫一句英文' }).fill('Rents rise unless cities act.');
  await viewer.getByRole('button', { name: '檢查我寫的' }).click();
  await expect(viewer).toContainText('Rents will rise unless cities act.');
  await expect(viewer).toContainText('主要子句要用 will');
});

test('音色、音量和震動手感可以挑，重開還在', async ({ page }) => {
  await page.goto('./#/settings');
  await page.getByRole('switch', { name: '音效' }).check();
  await page.getByRole('group', { name: '音色' }).getByText('泡泡').click();
  await page.getByRole('group', { name: '震動手感' }).getByText('厚實').click();
  await page.reload();
  await expect(page.getByRole('radio', { name: '泡泡' })).toBeChecked();
  await expect(page.getByRole('radio', { name: '厚實' })).toBeChecked();
  await expect(page.getByRole('slider', { name: '音量' })).toBeVisible();
});
