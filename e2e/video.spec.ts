import { expect, test, type Page } from '@playwright/test';

/** 假的播放器：照 YouTube 的訊息格式回報，時間走得比較快。 */
const PLAYER = `<script>
let time = 0, playing = false, on = false;
const say = (event, info) => on && parent.postMessage(JSON.stringify({ event, info }), '*');
window.calls = [];
addEventListener('message', ({ data }) => {
  const { event, func, args } = JSON.parse(data);
  if (event === 'listening') { on = true; say('initialDelivery', { videoData: { title: 'Storm at Sea' }, currentTime: 0 }); return; }
  window.calls.push([func, ...args]);
  if (func === 'seekTo') time = args[0];
  if (func === 'playVideo') { playing = true; say('infoDelivery', { playerState: 1 }); }
  if (func === 'pauseVideo') { playing = false; say('infoDelivery', { playerState: 2 }); }
});
setInterval(() => { if (playing) { time += 0.5; say('infoDelivery', { currentTime: time }); } }, 100);
</script>`;
const CAPTIONS = '0:00\nThe sea was calm.\n0:03\nNobody expected\n0:05\nthe storm.\n0:08\nThen it came.\n';

async function open(page: Page) {
  await page.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({ contentType: 'text/html', body: PLAYER }));
  await page.goto('./#/read');
  await page.getByText('聽力', { exact: true }).click();
  await page.getByRole('button', { name: '加入影片' }).click();
  const form = page.getByRole('dialog', { name: '加入影片' });
  await form.getByLabel('影片網址').fill('https://youtu.be/abcdefghijk');
  await form.getByLabel('字幕', { exact: true }).fill(CAPTIONS);
  await form.getByRole('button', { name: '開始聽' }).click();
  return page.getByRole('dialog', { name: '聽力' });
}
const calls = (page: Page) => page.frames().find((frame) => frame.url().includes('nocookie'))!.evaluate(() => (window as unknown as { calls: [string, ...unknown[]][] }).calls);

test('點一句就從那句播，字幕跟著往下走，片名自動帶入', async ({ page }) => {
  const room = await open(page);
  await room.getByRole('button', { name: /Nobody expected the storm/ }).click();
  await expect.poll(() => calls(page)).toEqual([['seekTo', 3, true], ['playVideo']]);
  await expect(room.locator('[aria-current="true"]')).toContainText('Then it came.');
  await room.getByRole('button', { name: '暫停' }).click();
  await room.getByRole('button', { name: '關閉' }).click();
  await expect(page.getByRole('button', { name: /^Storm at Sea.*第 3 句，共 3 句/ })).toBeVisible();
});

test('重複：播完一句回到開頭，不會跑到下一句', async ({ page }) => {
  const room = await open(page);
  await room.getByRole('button', { name: '重複' }).click();
  await expect.poll(async () => (await calls(page)).filter(([name, at]) => name === 'seekTo' && at === 0).length).toBeGreaterThan(2);
  await expect(room.locator('[aria-current="true"]')).toContainText('The sea was calm.');
});

test('聽寫：看不到字幕，播完一句自動停，對答案標出聽錯的字', async ({ page }) => {
  const room = await open(page);
  await room.getByText('聽寫', { exact: true }).click();
  await expect(room.getByText('The sea was calm.')).toHaveCount(0);
  await room.getByRole('button', { name: '重聽' }).click();
  await expect.poll(async () => (await calls(page)).at(-1)).toEqual(['pauseVideo']);
  const input = room.getByRole('textbox', { name: '寫下聽到的句子' });
  await input.fill('the see was calm');
  await input.press('Enter');
  await expect(room.getByText('聽對 3 / 4 個字')).toBeVisible();
  await expect(room.locator('mark')).toHaveText('sea');
  // 答案真的看得到，不只是在頁面裡
  expect((await room.getByRole('status').boundingBox())!.height).toBeLessThan(80);
  expect(await room.getByRole('status').evaluate((element) => element.checkVisibility({ opacityProperty: true, visibilityProperty: true }))).toBe(true);
  await room.getByRole('button', { name: '下一句', exact: true }).first().click();
  await expect(room.getByText('第 2 句，共 3 句')).toBeVisible();
  await expect(input).toHaveValue('');
});

test('網址或字幕不對會說清楚；字幕可以放進我的書', async ({ page }) => {
  const room = await open(page);
  await room.getByRole('button', { name: '把字幕放進「我的書」' }).click();
  await expect(room.getByRole('alert')).toContainText('字幕已放進');
  await room.getByRole('button', { name: '關閉' }).click();
  await page.getByRole('button', { name: '加入影片' }).click();
  const form = page.getByRole('dialog', { name: '加入影片' });
  await form.getByLabel('影片網址').fill('https://example.com/a');
  await form.getByLabel('字幕', { exact: true }).fill('no time');
  await form.getByRole('button', { name: '開始聽' }).click();
  await expect(form.getByRole('alert')).toContainText('不是 YouTube');
  await form.getByLabel('影片網址').fill('youtu.be/abcdefghijk');
  await form.getByRole('button', { name: '開始聽' }).click();
  await expect(form.getByRole('alert')).toContainText('找不到時間');
  await form.getByRole('button', { name: '取消' }).click();
  await page.getByText('我的書', { exact: true }).click();
  await expect(page.getByRole('button', { name: /^Storm at Sea/ })).toBeVisible();
});
