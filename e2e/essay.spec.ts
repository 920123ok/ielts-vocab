import { expect, test, type Page } from '@playwright/test';

async function open(page: Page, topic = /schools have stopped/) {
  await page.goto('./#/read');
  await page.getByText('寫作', { exact: true }).click();
  await page.getByRole('button', { name: '寫一篇' }).click();
  await page.getByRole('dialog', { name: '選題目' }).getByRole('button', { name: topic }).click();
  return page.getByRole('dialog', { name: '寫作' });
}

test('邊寫邊標錯，點一下就改好，關掉再開還在', async ({ page }, { project }) => {
  const room = await open(page);
  const field = room.getByRole('textbox', { name: '作文' });
  await field.pressSequentially('She suggested me to go. The goverment is slow.');
  const fix = room.getByRole('status');
  if (project.name === 'phone') await expect(fix.getByText(/^\d \/ 2$/)).toBeVisible({ timeout: 30_000 });
  else await expect(fix.getByRole('listitem')).toHaveCount(2, { timeout: 30_000 }); // 一個是自己的規則，一個是 Harper
  await field.press('ControlOrMeta+Home');
  await expect(fix).toContainText('suggest 不接');
  await fix.getByRole('button', { name: 'suggested that I' }).click();
  await expect(fix).toContainText('goverment');
  await fix.getByRole('button', { name: 'government', exact: true }).click();
  await expect(field).toHaveValue('She suggested that I go. The government is slow.');
  await expect(fix).toContainText('沒有抓到錯誤');
  await expect(room.getByText('9 / 250 字')).toBeVisible();
  await room.getByRole('button', { name: '關閉' }).click();
  await page.reload();
  await page.getByRole('button', { name: /^Some schools.*9 \/ 250 字/ }).click();
  await expect(field).toHaveValue(/government is slow/);
});

test('畫線的位置和輸入框的字對齊', async ({ page }) => {
  const room = await open(page);
  await room.getByRole('textbox').fill(`${'The river runs beside the old library and the school. '.repeat(9)}There is many problems.`);
  await expect(room.locator('mark').last()).toHaveText('There is');
  const [back, front] = await room.locator('.paper > *').evaluateAll((elements) => elements.map((element) => {
    // 量排版尺寸；getBoundingClientRect 會量到開場動畫縮小的樣子
    const { offsetWidth: width, offsetHeight: height } = element as HTMLElement;
    return { width, height, inner: element.scrollHeight, font: getComputedStyle(element).font };
  }));
  expect(front!.width).toBe(back!.width);
  expect(front!.font).toBe(back!.font);
  expect(front!.inner).toBeLessThanOrEqual(back!.height + 1);
});

test('關掉「邊寫邊改」就不標錯；空白的作文不留', async ({ page }) => {
  const room = await open(page);
  await room.getByRole('switch', { name: '即時改錯' }).uncheck({ force: true });
  await room.getByRole('textbox').fill('There is many problems.');
  await expect(room.getByText('模擬考試中')).toBeVisible();
  await expect(room.locator('mark')).toHaveCount(0);
  await room.getByRole('textbox').fill('');
  await room.getByRole('button', { name: '關閉' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: '寫一篇' })).toBeVisible();
});

test('請 Gemini 評分：四項分數、改寫可以直接套用', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('gemini-key', 'test'));
  const score = (band: number) => ({ band, note: '例子不夠具體。' });
  const review = { task: score(6), coherence: score(6), vocabulary: score(7), grammar: score(6), next: '練習寫主題句。', fixes: [{ from: 'homework is bad', to: 'homework can be harmful', why: '語氣比較客觀。' }] };
  let sent = '';
  await page.route('https://generativelanguage.googleapis.com/**', (route) => {
    sent = route.request().postData() ?? '';
    return route.fulfill({ json: { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(review) }] } }] } });
  });
  const room = await open(page);
  await room.getByRole('textbox').fill(`I think homework is bad. ${'It takes time from sleep and play every day. '.repeat(4)}`);
  await room.getByText('評分', { exact: true }).click();
  await room.getByRole('button', { name: '請 Gemini 評分' }).click();
  await expect(room.getByRole('heading', { name: '約 6.5 分' })).toBeVisible();
  expect(sent).toContain('Some schools have stopped');
  await room.getByRole('button', { name: '換成這句' }).click();
  await expect(room.locator('textarea')).toHaveValue(/^I think homework can be harmful\./);
});

test('手機一次一張建議卡，左右滑換；電腦全部列在右邊，用鍵盤採用', async ({ page }, { project }) => {
  const room = await open(page);
  const field = room.getByRole('textbox', { name: '作文' });
  await field.fill('There is many problems. In the one hand, cars are fast.');
  const fix = room.getByRole('status');
  await field.press('ControlOrMeta+Home');
  if (project.name === 'phone') {
    await expect(fix).toContainText('There are');
    const swipe = (from: number, to: number) => room.locator('.slip').evaluate((element, [from, to]) => {
      const touch = (x: number) => new Touch({ identifier: 1, target: element, clientX: x, clientY: 700 });
      element.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [touch(from!)], changedTouches: [touch(from!)] }));
      element.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [touch(to!)] }));
    }, [from, to]);
    await swipe(330, 60);
    await expect(fix).toContainText('on the one hand');
    await expect(fix).not.toContainText('There are');
    return;
  }
  await expect(room.getByRole('region', { name: '題目' })).toBeInViewport();
  await expect(fix.getByRole('button', { name: /In the one hand/ })).toBeVisible();
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(field).toHaveValue(/^There are many/);
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(field).toHaveValue(/On the one hand/i);
});
