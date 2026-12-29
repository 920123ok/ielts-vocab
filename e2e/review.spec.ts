import { expect, test, type Page } from '@playwright/test';

const MORNING = new Date(2027, 0, 5, 9);

async function start(page: Page, newLimit = 20) {
  await page.clock.setFixedTime(MORNING);
  await page.addInitScript((limit) => {
    if (!localStorage.getItem('prefs')) localStorage.setItem('prefs', JSON.stringify({ newLimit: limit }));
  }, newLimit);
  await page.goto('./');
  await page.getByRole('button', { name: '開始複習' }).click();
  const review = page.getByRole('dialog', { name: '每日複習' });
  await expect(review).toBeVisible();
  return review;
}

test('看答案後才能評分，評完換下一張，重開後進度還在', async ({ page }) => {
  const review = await start(page);
  await expect(review.getByRole('status')).toHaveText('還剩 20 張');
  await expect(review.getByRole('button', { name: /記得/ })).toHaveCount(0);
  const first = await review.locator('.slider:not(.copy) .headword').innerText();
  await review.getByRole('button', { name: '看答案' }).click();
  await expect(review.locator('.slider:not(.copy) .zh')).toBeVisible();
  await expect(review.getByRole('button', { name: /^記得/ })).toContainText('5 天');
  await review.getByRole('button', { name: /^記得/ }).click();
  await expect(review.getByRole('status')).toHaveText('還剩 19 張');
  await expect(review.locator('.slider:not(.copy) .headword')).not.toHaveText(first);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('今天有 19 張卡');
});

test('按重來的卡會再出現，全部做完後顯示下一次時間', async ({ page }) => {
  const review = await start(page, 2);
  const answer = async (name: RegExp) => {
    await review.getByRole('button', { name: '看答案' }).click();
    await review.getByRole('button', { name }).click();
  };
  const first = await review.locator('.slider:not(.copy) .headword').innerText();
  await answer(/^重來/);
  await expect(review.locator('.slider:not(.copy) .headword')).not.toHaveText(first);
  await answer(/^簡單/);
  await expect(review.locator('.slider:not(.copy) .headword')).toHaveText(first);
  await answer(/^簡單/);
  await expect(review.getByText('今天做完了')).toBeVisible();
  await expect(review.getByText('下一次：明天')).toBeVisible();
  await review.getByRole('button', { name: '回到今日' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('今天做完了');
  await expect(page.getByRole('group', { name: '練習' }).getByRole('button')).toHaveCount(3);

  await page.clock.setFixedTime(new Date(2027, 0, 10, 9));
  await page.reload();
  await expect(page.getByText('1 張複習，2 個新字')).toBeVisible();
});

test('手機很慢時，剛忘掉的字也能接著考，做完後畫面會說時間', async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 8 });
  const review = await start(page, 1);
  for (const [minute, name] of [[1, /^重來/], [11, /^記得/]] as const) {
    await review.getByRole('button', { name: '看答案' }).click();
    await page.clock.setFixedTime(new Date(MORNING.getTime() + minute * 60_000));
    await review.getByRole('button', { name }).click();
  }
  await expect(review.getByText('目前做完了')).toBeVisible();
  await expect(review.getByText(/^下一次：今天 \d\d:\d\d$/)).toBeVisible();
});

test('按錯可以復原', async ({ page }) => {
  const review = await start(page);
  await expect(review.getByRole('button', { name: '復原' })).toBeDisabled();
  const first = await review.locator('.slider:not(.copy) .headword').innerText();
  await review.getByRole('button', { name: '看答案' }).click();
  await review.getByRole('button', { name: /^簡單/ }).click();
  await expect(review.getByRole('status')).toHaveText('還剩 19 張');
  await review.getByRole('button', { name: '復原' }).click();
  await expect(review.getByRole('status')).toHaveText('還剩 20 張');
  await expect(review.locator('.slider:not(.copy) .headword')).toHaveText(first);
});

test('鍵盤：一打開就能用空白鍵看答案，數字鍵評分', async ({ page }) => {
  const review = await start(page);
  await page.keyboard.press('3');
  await expect(review.getByRole('status')).toHaveText('還剩 20 張');
  await page.keyboard.press(' ');
  await expect(review.locator('.slider:not(.copy) .face')).toHaveAttribute('data-open', 'true');
  await page.keyboard.press('3');
  await expect(review.getByRole('status')).toHaveText('還剩 19 張');
});

test('複習一打開，馬上按空白鍵也有效', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '開始複習' }).evaluate((button: HTMLButtonElement) => {
    new MutationObserver((_, observer) => {
      if (!document.querySelector('dialog.viewer[open]')) return;
      observer.disconnect();
      dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    }).observe(document.body, { subtree: true, childList: true, attributes: true });
    button.click();
  });
  await expect(page.locator('.slider:not(.copy) .face')).toHaveAttribute('data-open', 'true');
});

test('滑鼠按看答案後，數字鍵和空白鍵仍然有效', async ({ page }) => {
  const review = await start(page);
  await review.getByRole('button', { name: '看答案' }).click();
  await page.keyboard.press('3');
  await expect(review.getByRole('status')).toHaveText('還剩 19 張');
  await review.getByRole('button', { name: '看答案' }).click();
  await review.getByRole('button', { name: /^記得/ }).click();
  await expect(review.getByRole('status')).toHaveText('還剩 18 張');
  await page.keyboard.press(' ');
  await expect(review.locator('.slider:not(.copy) .face')).toHaveAttribute('data-open', 'true');
});

test('複習中不會跳出快速搜尋，免得數字鍵同時評分', async ({ page }) => {
  await start(page);
  await page.keyboard.press('/');
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('combobox', { name: '快速搜尋' })).toBeHidden();
});

test('評分後立刻重開，那次評分不會遺失', async ({ page }) => {
  const review = await start(page);
  await review.getByRole('button', { name: '看答案' }).click();
  const reloaded = page.waitForEvent('load');
  await review.getByRole('button', { name: /^記得/ }).evaluate((button: HTMLButtonElement) => {
    button.click();
    // 等同手機上評完分馬上滑掉 app
    setTimeout(() => location.reload());
  });
  await reloaded;
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('今天有 19 張卡');
});

test('評分按鈕在畫面下方，大小好按，畫面不會左右捲動', async ({ page }) => {
  const review = await start(page);
  await review.getByRole('button', { name: '看答案' }).click();
  const height = page.viewportSize()!.height;
  for (const name of [/^重來/, /^困難/, /^記得/, /^簡單/]) {
    const box = (await review.getByRole('button', { name }).boundingBox())!;
    expect(box.y).toBeGreaterThan(height * 0.75);
    expect(box.height).toBeGreaterThanOrEqual(56);
    expect(box.width).toBeGreaterThanOrEqual(56);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('單字上下左右置中，小圖不會蓋到單字', async ({ page }) => {
  const review = await start(page);
  // 開啟動畫會移動位置，跑完再量
  await review.evaluate((dialog) => Promise.all(dialog.getAnimations({ subtree: true }).map((animation) => animation.finished)));
  const stage = (await review.locator('.stage').boundingBox())!;
  const face = (await review.locator('.slider:not(.copy) .face').boundingBox())!;
  const word = (await review.locator('.slider:not(.copy) .headword').boundingBox())!;
  const art = (await review.locator('.art').boundingBox())!;
  expect(Math.abs(face.y + face.height / 2 - (stage.y + stage.height / 2))).toBeLessThan(2);
  expect(Math.abs(word.x + word.width / 2 - (stage.x + stage.width / 2))).toBeLessThan(2);
  expect(art.y + art.height).toBeLessThanOrEqual(word.y);
});

test('每日新字上限可以調整', async ({ page }) => {
  await page.goto('./#/settings');
  const limit = page.getByRole('spinbutton', { name: '每天最多學幾個新字' });
  await expect(limit).toHaveValue('20');
  await page.getByRole('button', { name: '減少 5 個' }).click();
  await expect(limit).toHaveValue('15');
  await limit.fill('999');
  await limit.blur();
  await expect(limit).toHaveValue('200');
  await limit.fill('3');
  await limit.blur();
  await page.getByRole('link', { name: '今日' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('今天有 3 張卡');
});

test('做完單字卡，接著聽、寫，或讀用到這些字的文章', async ({ page }) => {
  const review = await start(page, 1);
  const word = await review.locator('.slider:not(.copy) .headword').innerText();
  const entry = { id: 'fym-1', title: 'A test article', source: 'fym', topic: '科技', date: '2026-01-01', added: '2026-01-01', words: 100, score: 0.5, tier: 1, pic: 'robot' };
  await page.route('**/library/words.json', (route) => route.fulfill({ json: { ids: ['a', 'fym-1'], words: { [word.toLowerCase()]: [1] } } }));
  await page.route('**/library/index.json', (route) => route.fulfill({ json: { updated: '2027-01-08', articles: [entry] } }));
  await page.route('**/library/fym-1.json', (route) => route.fulfill({ json: { ...entry, authors: 'Ann', url: 'https://example.com', blocks: [{ kind: 'text', text: 'Every neuron needs rest.' }], glossary: [] } }));
  await review.getByRole('button', { name: '看答案' }).click();
  await review.getByRole('button', { name: /^簡單/ }).click();
  const next = review.getByRole('group', { name: '練習' });
  await next.getByRole('button', { name: '寫' }).click();
  await expect(page.getByRole('button', { name: '寫一篇' })).toBeVisible();
  await expect(page.getByRole('radio', { name: '寫作' })).toBeChecked();
  await page.goto('./#/today');
  await page.getByRole('group', { name: '練習' }).getByRole('button', { name: '聽' }).click();
  await expect(page.getByRole('button', { name: '加入影片' })).toBeVisible();
  await page.goto('./#/today');
  await page.waitForLoadState('networkidle');
  await page.getByRole('group', { name: '練習' }).getByRole('button', { name: '讀' }).click();
  await expect(page.getByRole('dialog', { name: '閱讀' })).toContainText('Every neuron needs rest.');
});
