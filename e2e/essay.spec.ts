import { expect, test, type Page } from '@playwright/test';

async function open(page: Page, topic = /schools have stopped/) {
  await page.goto('./#/read');
  await page.getByText('寫作', { exact: true }).click();
  await page.getByRole('button', { name: '寫一篇' }).click();
  await page.getByRole('dialog', { name: '選題目' }).getByRole('button', { name: topic }).click();
  return page.getByRole('dialog', { name: '寫作' });
}

test('邊寫邊標錯，點一下就改好，關掉再開還在', async ({ page }) => {
  const room = await open(page);
  const field = room.getByRole('textbox', { name: '作文' });
  await field.pressSequentially('She suggested me to go. The goverment is slow.');
  const fix = room.getByRole('status');
  await expect(fix).toContainText('共 2 處', { timeout: 30_000 }); // 一個是自己的規則，一個是 Harper
  await field.press('ControlOrMeta+Home');
  await expect(fix).toContainText('suggest 不接');
  await fix.getByRole('button', { name: 'suggested that I' }).click();
  await expect(fix).toContainText('goverment');
  await fix.getByRole('button', { name: 'government', exact: true }).click();
  await expect(field).toHaveValue('She suggested that I go. The government is slow.');
  await expect(fix).toContainText('目前沒有抓到錯誤');
  await expect(room.getByText('9 / 250 字')).toBeVisible();
  await room.getByRole('button', { name: '關閉' }).click();
  await page.reload();
  await page.getByRole('button', { name: /^Some schools.*9 字/ }).click();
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
  await room.getByLabel('邊寫邊改').uncheck();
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
  await room.getByRole('button', { name: '請 Gemini 評分' }).click();
  await expect(room.getByRole('heading', { name: '約 6.5 分' })).toBeVisible();
  expect(sent).toContain('Some schools have stopped');
  await room.getByRole('button', { name: '換成這句' }).click();
  await expect(room.getByRole('textbox')).toHaveValue(/^I think homework can be harmful\./);
});
