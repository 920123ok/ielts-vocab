import { expect, test, type Locator, type Page } from '@playwright/test';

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

async function shelf(page: Page) {
  await page.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({ contentType: 'text/html', body: PLAYER }));
  await page.goto('./#/read');
  await page.getByText('聽力', { exact: true }).click();
}
async function start(page: Page) {
  await page.getByRole('button', { name: '加入素材' }).click();
  return page.getByRole('dialog', { name: '加入素材' });
}
async function open(page: Page) {
  await shelf(page);
  const form = await start(page);
  await form.getByRole('textbox').fill('https://youtu.be/abcdefghijk');
  await form.getByRole('button', { name: '加入' }).click();
  const room = page.getByRole('dialog', { name: '聽力' });
  await room.getByRole('button', { name: '貼上字幕' }).click();
  await room.getByRole('textbox', { name: '字幕' }).fill(CAPTIONS);
  await room.getByRole('button', { name: '完成' }).click();
  return room;
}
/** 播放器還沒掛上頁面時是 undefined，等它的地方會再問。 */
const calls = async (page: Page) => page.frames().find((frame) => frame.url().includes('nocookie'))?.evaluate(() => (window as unknown as { calls: [string, ...unknown[]][] }).calls);
/** 這一句：手機和電腦都放大在中間。 */
const now = (room: Locator) => room.locator('.now');
/** 逐字稿：電腦一直在右邊，手機要按才蓋上來。 */
const list = async (room: Locator, project: string) => {
  if (project === 'phone') await room.getByRole('button', { name: '逐字稿' }).click();
  return room.getByRole('region', { name: '逐字稿' });
};
/** 一秒的無聲 WAV，瀏覽器真的能播。 */
const wav = (seconds: number) => {
  const size = seconds * 8000;
  const file = Buffer.alloc(44 + size, 128);
  file.write('RIFF', 0); file.writeUInt32LE(36 + size, 4); file.write('WAVEfmt ', 8); file.writeUInt32LE(16, 16); file.writeUInt16LE(1, 20); file.writeUInt16LE(1, 22);
  file.writeUInt32LE(8000, 24); file.writeUInt32LE(8000, 28); file.writeUInt16LE(1, 32); file.writeUInt16LE(8, 34); file.write('data', 36); file.writeUInt32LE(size, 40);
  return file;
};

test('點一句就從那句播，字幕跟著往下走，片名自動帶入', async ({ page }, { project }) => {
  const room = await open(page);
  const lines = await list(room, project.name);
  await lines.getByRole('button', { name: /Nobody expected the storm/ }).click();
  await expect.poll(() => calls(page)).toEqual([['seekTo', 3, true], ['playVideo']]);
  await expect(room.locator('[aria-current="true"]')).toContainText('Then it came.');
  await room.getByRole('button', { name: '暫停' }).click();
  await room.getByRole('button', { name: '關閉' }).click();
  await expect(page.getByRole('button', { name: /^Storm at Sea.*第 3 句，共 3 句/ })).toBeVisible();
});

test('重複：播完一句回到開頭，不會跑到下一句', async ({ page }) => {
  const room = await open(page);
  await room.getByRole('button', { name: '重複' }).click();
  await expect.poll(async () => (await calls(page))?.filter(([name, at]) => name === 'seekTo' && at === 0).length ?? 0).toBeGreaterThan(2);
  await expect(now(room)).toContainText('The sea was calm.');
});

test('聽寫：看不到字幕，寫對的字馬上出現，看答案標出聽錯的字', async ({ page }) => {
  const room = await open(page);
  await room.getByText('聽寫', { exact: true }).click();
  await expect(room.getByText('The sea was calm.')).toHaveCount(0);
  await room.getByRole('button', { name: '重聽' }).click();
  await expect.poll(async () => (await calls(page))?.at(-1)).toEqual(['pauseVideo']);
  const input = room.getByRole('textbox', { name: '寫下聽到的句子' });
  await input.fill('the see was');
  await expect(room.locator('.slots > span')).toHaveText(['The', 'was']);
  await input.fill('the see was calm');
  await input.press('Enter');
  await expect(room.locator('.score')).toHaveText('3 / 4');
  await expect(room.locator('mark')).toHaveText('sea');
  // 答案真的看得到，不只是在頁面裡
  await expect(room.getByRole('status')).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Enter');
  await expect(room.getByText('2 / 3', { exact: true })).toBeVisible();
  await expect(input).toHaveValue('');
});

test('聽寫卡住：點空格提示一個字，提示的不算分', async ({ page }) => {
  const room = await open(page);
  await room.getByText('聽寫', { exact: true }).click();
  await room.getByRole('button', { name: '提示第 2 個字' }).click();
  await room.getByRole('textbox', { name: '寫下聽到的句子' }).fill('the was calm');
  await expect(room.locator('.score')).toHaveText('3 / 4');
});

test('點句子裡的字查字典，加進單字卡', async ({ page }) => {
  const room = await open(page);
  await now(room).getByRole('button', { name: 'calm.' }).click();
  const peek = room.getByRole('region', { name: '單字解釋' });
  await peek.getByRole('textbox', { name: '自己填中文意思' }).fill('平靜的');
  await peek.getByRole('button', { name: '加入單字卡' }).click();
  await expect(peek.getByRole('status').filter({ hasText: '已加入單字卡：calm 平靜的' })).toBeVisible();
});

test('手機左右滑換句，電腦用鍵盤', async ({ page }, { project }) => {
  const room = await open(page);
  if (project.name === 'phone') {
    const swipe = (from: number, to: number) => room.locator('.stage-line').evaluate((element, [from, to]) => {
      const touch = (x: number) => new Touch({ identifier: 1, target: element, clientX: x, clientY: 400 });
      element.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [touch(from!)], changedTouches: [touch(from!)] }));
      element.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [touch(to!)] }));
    }, [from, to]);
    await swipe(330, 60);
    await expect(now(room)).toContainText('Nobody expected');
    await swipe(60, 330);
    await expect(now(room)).toContainText('The sea was calm.');
    await expect(room.getByRole('region', { name: '逐字稿' })).toBeHidden();
    return;
  }
  await expect(room.getByRole('region', { name: '逐字稿' })).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await calls(page))?.[0]).toEqual(['seekTo', 3, true]);
  await page.keyboard.press(' ');
  await expect.poll(async () => (await calls(page))?.at(-1)).toEqual(['pauseVideo']);
  await page.keyboard.press('h');
  await expect(now(room)).toHaveAttribute('data-veiled', 'true');
});

test('跟讀：錄下自己的聲音，停下來就能聽', async ({ page }) => {
  // 用合成的聲音當麥克風
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const audio = new AudioContext();
      const out = audio.createMediaStreamDestination();
      const tone = audio.createOscillator();
      tone.connect(out);
      tone.start();
      return out.stream;
    };
  });
  const room = await open(page);
  await room.getByText('跟讀', { exact: true }).click();
  await expect(room.getByRole('button', { name: '我的', exact: true })).toBeDisabled();
  await room.getByRole('button', { name: '錄音', exact: true }).click();
  await expect.poll(() => room.locator('.wave i').count()).toBeGreaterThan(5);
  await room.getByRole('button', { name: '停止錄音' }).click();
  await expect(room.getByRole('button', { name: /^我的/ })).toBeEnabled();
});

test('自己的音檔和字幕檔一起選，關掉再開還能播', async ({ page }) => {
  await shelf(page);
  const form = await start(page);
  await form.locator('input[type=file]').setInputFiles([
    { name: 'Unit 3.wav', mimeType: 'audio/wav', buffer: wav(6) },
    { name: 'Unit 3.srt', mimeType: 'application/x-subrip', buffer: Buffer.from('1\n00:00:00,000 --> 00:00:01,000\nHello there.\n\n2\n00:00:02,000 --> 00:00:03,000\nGood night.\n') },
  ]);
  const room = page.getByRole('dialog', { name: '聽力' });
  await expect(now(room)).toContainText('Hello there.');
  await room.getByRole('button', { name: '關閉' }).click();
  await page.reload();
  await page.getByRole('button', { name: /^Unit 3.*共 2 句/ }).click();
  await room.getByText('跟讀', { exact: true }).click();
  await room.getByRole('button', { name: '下一句' }).click();
  // 播完這一句就停
  await expect(room.getByRole('button', { name: '暫停' })).toBeVisible();
  await expect(room.getByRole('button', { name: '重聽' })).toBeVisible();
  const time = await room.locator('video').evaluate((media: HTMLVideoElement) => media.currentTime);
  expect(time).toBeGreaterThanOrEqual(3);
  expect(time).toBeLessThan(3.6);
});

test('搜尋 Podcast，選一集就能聽；沒有字幕可以交給 Gemini', async ({ page }) => {
  await page.route('https://itunes.apple.com/**', (route) => route.fulfill({
    json: { results: route.request().url().includes('/search') ? [{ collectionId: 7, collectionName: 'Sea Talk', artistName: 'Radio' }] : [{ trackId: 8, trackName: 'Storms', releaseDate: '2026-12-01T00:00:00Z', trackTimeMillis: 60_000, episodeUrl: 'https://media.example.com/storms.wav' }] },
  }));
  await page.route('https://media.example.com/**', (route) => route.fulfill({ contentType: 'audio/wav', headers: { 'access-control-allow-origin': '*' }, body: wav(6) }));
  let sent = '';
  await page.route('https://generativelanguage.googleapis.com/**', (route) => {
    sent = route.request().postData() ?? '';
    return route.fulfill({ json: { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ lines: [{ time: '00:00', text: 'Storms are coming.' }, { time: '00:03', text: 'Stay inside.' }] }) }] } }] } });
  });
  await page.addInitScript(() => localStorage.setItem('gemini-key', 'test-key'));
  await shelf(page);
  const form = await start(page);
  await form.getByRole('textbox').fill('sea talk');
  await form.getByRole('button', { name: '搜尋' }).click();
  await form.getByRole('button', { name: /Sea Talk/ }).click();
  await form.getByRole('button', { name: /Storms/ }).click();
  const room = page.getByRole('dialog', { name: '聽力' });
  await room.getByRole('button', { name: '用 Gemini 聽寫' }).click();
  await expect(now(room)).toContainText('Storms are coming.');
  await expect(room.getByText('1 / 2', { exact: true })).toBeVisible();
  expect(sent).toContain('audio/wav');
});

test('網站不讓 app 讀音檔：下載後選回來，接著聽寫', async ({ page }) => {
  await page.route('https://media.example.com/**', (route) => (route.request().resourceType() === 'fetch' ? route.abort() : route.fulfill({ contentType: 'audio/wav', body: wav(6) })));
  await shelf(page);
  const form = await start(page);
  await form.getByRole('textbox').fill('https://media.example.com/storms.wav');
  await form.getByRole('button', { name: '加入' }).click();
  const room = page.getByRole('dialog', { name: '聽力' });
  await room.getByRole('button', { name: '自動聽寫' }).click();
  await expect(room.getByRole('link', { name: '下載' })).toHaveAttribute('href', 'https://media.example.com/storms.wav');
  await room.locator('input[type=file]').setInputFiles({ name: 'storms.wav', mimeType: 'audio/wav', buffer: wav(6) });
  await expect(room.getByRole('button', { name: '自動聽寫' })).toBeVisible();
  await expect.poll(() => room.locator('video').getAttribute('src')).toMatch(/^blob:/);
});

test('從手機分享 YouTube 網址，直接打開', async ({ page }) => {
  await page.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({ contentType: 'text/html', body: PLAYER }));
  await page.goto('./?title=Storm&text=https%3A%2F%2Fyoutu.be%2Fabcdefghijk');
  await expect(page.getByRole('dialog', { name: '聽力' })).toBeVisible();
  expect(new URL(page.url()).search).toBe('');
});

test('網址或字幕不對會說清楚；字幕可以放進我的書', async ({ page }, { project }) => {
  const room = await open(page);
  const lines = await list(room, project.name);
  await lines.getByRole('button', { name: '放進「我的書」' }).click();
  if (project.name === 'phone') await room.getByRole('button', { name: '逐字稿' }).click();
  await expect(room.getByRole('alert')).toContainText('已放進');
  await room.getByRole('button', { name: '關閉' }).click();
  const form = await start(page);
  await form.getByRole('textbox').fill('https://www.youtube.com/@channel');
  await form.getByRole('button', { name: '加入' }).click();
  await expect(form.getByRole('alert')).toContainText('沒有單一影片');
  await form.getByRole('textbox').fill('https://youtu.be/abcdefghij2');
  await form.getByRole('button', { name: '加入' }).click();
  await room.getByRole('button', { name: '貼上字幕' }).click();
  await room.getByRole('textbox', { name: '字幕' }).fill('no time');
  await room.getByRole('button', { name: '完成' }).click();
  await expect(room.getByRole('alert')).toContainText('找不到時間');
  await room.getByRole('button', { name: '關閉' }).click();
  await page.getByText('我的書', { exact: true }).click();
  await expect(page.getByRole('button', { name: /^Storm at Sea/ })).toBeVisible();
});

const enter = async (page: Page, ...tiles: RegExp[]) => { for (const name of tiles) await page.locator('.shelf').filter({ hasText: name }).click(); };
test('大學影片點了就播，片名用清單上的，下次在我的素材裡', async ({ page }) => {
  await shelf(page);
  await enter(page, /大學影片/, /科技/, /材料與發明/);
  const list = page.getByRole('list', { name: '大學影片' });
  await expect(page.getByRole('list', { name: '聽力示範' })).toHaveCount(0);
  await list.getByRole('button', { name: /The Science of Shampoo/ }).click();
  const room = page.getByRole('dialog', { name: '聽力' });
  await expect(room.locator('iframe')).toHaveAttribute('src', /embed\/g8GnaWJYhHw/);
  await expect.poll(() => calls(page)).toBeDefined();
  await page.waitForTimeout(500);
  await room.getByRole('button', { name: '關閉' }).click();
  for (let step = 0; step < 3; step += 1) await page.getByRole('button', { name: '返回' }).click();
  await expect(page.getByRole('list', { name: '我的素材' }).getByRole('button', { name: /^The Science of Shampoo/ })).toBeVisible();
});

test('先選主題，再選大學影片，只剩那個主題', async ({ page }) => {
  await shelf(page);
  await enter(page, /文化/, /大學影片/, /生活與交流/);
  const list = page.getByRole('list', { name: '大學影片' });
  await expect(list).toContainText('Law and Literature in Japan');
  await expect(list).not.toContainText('The Science of Shampoo');
});

test('有官方文字稿的影片，可以直接打開文字稿', async ({ page }) => {
  await shelf(page);
  await enter(page, /大學影片/, /社會/, /城市與住房/);
  await page.getByRole('list', { name: '大學影片' }).getByRole('button', { name: /Unlocking the Housing Crisis/ }).click();
  await expect(page.getByRole('dialog', { name: '聽力' }).getByRole('link', { name: '官方文字稿' })).toHaveAttribute('href', /housing-crisis/);
});
