import { expect, test, type Page } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';
import { tapWord } from './tap';

// 這裡測自己的書；文章庫在 library.spec.ts
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('prefs', JSON.stringify({ shelf: 'mine', ...JSON.parse(localStorage.getItem('prefs') ?? '{}') }))));

const SENTENCE = 'The harbour wall had stood for centuries before the storm carried it away.';
const page = (body: string) => `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><body>${body}</body></html>`;

function epub(): Buffer {
  const filler = Array.from({ length: 30 }, (_, i) => `<p>Paragraph ${i + 1}. ${SENTENCE}</p>`).join('');
  const files = {
    'META-INF/container.xml': '<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="content.opf"/></rootfiles></container>',
    'content.opf': '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>The Harbour</dc:title><dc:creator>A. Writer</dc:creator></metadata><manifest><item id="a" href="a.xhtml"/><item id="b" href="b.xhtml"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>',
    'a.xhtml': page(`<h1>Morning</h1><p>${SENTENCE}</p><script>document.title = 'hacked'</script><img src="x" onerror="document.title='hacked'"/>`),
    'b.xhtml': page(`<h1>Evening</h1>${filler}`),
  };
  return Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)]))));
}

/** 做好就跳到那張卡；看完關掉，回到讀到一半的地方。 */
async function closeNewCard(page: Page, word: string) {
  const viewer = page.getByRole('dialog', { name: '單字卡' });
  await expect(viewer).toContainText(word);
  await expect(viewer.getByRole('button', { name: '收起' })).toBeVisible(); // 直接是答案那面
  await viewer.getByRole('button', { name: '關閉' }).click();
  await expect(viewer).toHaveCount(0);
}

async function importBook(page: Page) {
  await page.goto('./#/read');
  await expect(page.getByRole('button', { name: /^Why cities/ })).toBeVisible();
  await page.locator('input[type=file]').setInputFiles({ name: 'harbour.epub', mimeType: 'application/epub+zip', buffer: epub() });
  const reader = page.getByRole('dialog', { name: '閱讀' });
  await expect(reader.getByRole('heading', { name: 'The Harbour' })).toBeVisible();
  return reader;
}

test('示範文章：點字看句中意思、看難句解析、加入單字卡', async ({ page }) => {
  await page.goto('./#/read');
  await page.getByRole('button', { name: /^Why cities/ }).click();
  const reader = page.getByRole('dialog', { name: '閱讀' });
  await tapWord(reader, 'dismissed');
  const sheet = reader.getByRole('region', { name: '單字解釋' });
  await expect(sheet.locator('.word')).toHaveText('dismissed as');
  await expect(sheet.locator('.sheet-zh')).toHaveText('被當成……而不受重視');
  await sheet.getByRole('button', { name: '加入單字卡' }).click();
  await closeNewCard(page, 'dismissed as');
  await expect(sheet.getByRole('status')).toContainText('已加入單字卡');

  await reader.getByRole('button', { name: '難句' }).nth(1).click();
  const hard = reader.getByRole('region', { name: '難句解析' });
  await expect(hard).toContainText('如今卻被視為緩解極端高溫最省錢的方法之一');
  await expect(reader.getByText('What was once', { exact: false }).first()).toBeInViewport();
  await expect(reader.getByRole('button', { name: '難句 C1' })).toBeVisible();
  await expect(hard).toContainText('約 C1');
  await expect(hard.getByRole('term')).toHaveText(['主詞', '動詞', '補語', '修飾']);
  await hard.getByRole('button', { name: '收起' }).click();
  await expect(hard).toHaveCount(0);

  await reader.getByRole('button', { name: '關閉' }).click();
  await page.goto('./#/cards');
  await page.getByRole('searchbox').fill('dismissed');
  await page.getByRole('button', { name: /^dismissed as/ }).click();
  const card = page.getByRole('dialog', { name: '單字卡' });
  await expect(card).toContainText('What was once dismissed as a costly experiment');
  await expect(card).not.toContainText('Band');
});

test('匯入 EPUB：章節、閱讀位置、書架都存得住，書裡的程式不會執行', async ({ page }) => {
  const reader = await importBook(page);
  await reader.getByRole('combobox', { name: '章節' }).selectOption('Evening');
  await reader.getByText('Paragraph 20.').scrollIntoViewIfNeeded();
  await expect(reader.getByText('Paragraph 20.')).toBeInViewport();
  await page.waitForTimeout(700); // 位置在停下來 0.4 秒後才存
  await page.reload();
  await page.getByRole('button', { name: /^The Harbour/ }).click();
  await expect(reader.getByText('Paragraph 20.')).toBeInViewport();
  expect(await page.title()).not.toBe('hacked');
});

test('沒有金鑰時，點字說明怎麼開啟註解，也能自己填意思', async ({ page }) => {
  const reader = await importBook(page);
  await tapWord(reader, 'centuries');
  const sheet = reader.getByRole('region', { name: '單字解釋' });
  await expect(sheet).toContainText('Gemini 金鑰');
  await expect(sheet.getByRole('button', { name: '加入單字卡' })).toBeDisabled();
  await sheet.getByRole('textbox').fill('好幾世紀');
  await sheet.getByRole('button', { name: '加入單字卡' }).click();
  await closeNewCard(page, 'centuries');
  await expect(sheet.getByRole('status')).toContainText('已加入');
});

test('面板一出現就打字，字不會被清掉', async ({ page }) => {
  const reader = await importBook(page);
  await expect(reader.locator('article')).toContainText('centuries');
  // 在畫面更新的當下填字，模擬慢的裝置
  await page.evaluate(() => {
    new MutationObserver((_, observer) => {
      const input = document.querySelector<HTMLInputElement>('.sheet .own');
      if (!input) return;
      observer.disconnect();
      input.value = '好幾世紀';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }).observe(document.querySelector('.reader')!, { childList: true, subtree: true });
  });
  await tapWord(reader, 'centuries');
  await page.waitForTimeout(300);
  await expect(reader.getByRole('textbox', { name: '自己填中文意思' })).toHaveValue('好幾世紀');
});

test.describe('Gemini（模擬回應）', () => {
  const note = {
    units: SENTENCE.replace('.', '').split(' ').map((t) => `${t === 'centuries' ? '*' : ''}${t}|${t} 的意思|`),
    hard: [{ s: SENTENCE, zh: '海堤屹立了好幾世紀，直到暴風雨把它捲走。', parts: [{ label: '主詞', en: 'The harbour wall', note: '海堤' }] }],
  };
  const reply = (value: unknown) => ({ json: { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(value) }] } }] } });

  async function withKey(page: Page) {
    const asked: string[] = [];
    await page.route('https://generativelanguage.googleapis.com/**', async (route) => {
      expect(route.request().url()).not.toContain('test-key');
      expect(route.request().headers()['x-goog-api-key']).toBe('test-key-1234');
      asked.push(route.request().postData()!);
      await route.fulfill(reply(note));
    });
    await page.goto('./#/settings');
    await page.getByLabel('Gemini 金鑰').fill('test-key-1234');
    await page.getByRole('button', { name: '儲存' }).click();
    await expect(page.getByText('…1234')).toBeVisible();
    return asked;
  }

  test('同意後才送出，註解存在裝置上，重開不再送', async ({ page }) => {
    const asked = await withKey(page);
    const reader = await importBook(page);
    await tapWord(reader, 'centuries');
    const sheet = reader.getByRole('region', { name: '單字解釋' });
    await expect(sheet).toContainText('傳給 Google 的 Gemini');
    await page.waitForTimeout(700);
    expect(asked).toHaveLength(0);

    await sheet.getByRole('button', { name: /^同意/ }).click();
    await expect(sheet.locator('.sheet-zh')).toHaveText('centuries 的意思');
    await expect(reader.locator('.key')).toHaveText('centuries');
    await expect(reader.getByRole('button', { name: '難句' })).toBeVisible();
    expect(asked).toHaveLength(1);

    await page.reload();
    await page.getByRole('button', { name: /^The Harbour/ }).click();
    await expect(reader.getByRole('button', { name: '難句' })).toBeVisible();
    await page.waitForTimeout(700);
    expect(asked).toHaveLength(1);
  });

  test('還沒同意時加單字卡，句子不會送出去', async ({ page }) => {
    const asked = await withKey(page);
    const reader = await importBook(page);
    await tapWord(reader, 'centuries');
    const sheet = reader.getByRole('region', { name: '單字解釋' });
    await sheet.getByRole('textbox').fill('好幾世紀');
    await sheet.getByRole('button', { name: '加入單字卡' }).click();
    await closeNewCard(page, 'centuries');
    await expect(sheet.getByRole('status')).toContainText('已加入');
    expect(asked).toHaveLength(0);
  });

  test('難句做成句型卡', async ({ page }) => {
    await withKey(page);
    const reader = await importBook(page);
    await tapWord(reader, 'centuries');
    await reader.getByRole('button', { name: /^同意/ }).click();
    await reader.getByRole('button', { name: '難句' }).click();
    const sheet = reader.getByRole('region', { name: '難句解析' });
    const card = { word: '… had p.p. before …', zh: '在……之前已經……', use: '先發生的用 had 加過去分詞。', blanks: ['had stood', 'before'], prompt: '他到之前火車已經開走了。', answer: 'The train had left before he arrived.', band: 5 };
    await page.unroute('https://generativelanguage.googleapis.com/**');
    await page.route('https://generativelanguage.googleapis.com/**', (route) => route.fulfill(reply(card)));
    await sheet.getByRole('button', { name: '做成句型卡' }).click();
    await closeNewCard(page, 'had p.p. before');
    await expect(sheet.getByRole('status')).toHaveText('已做成句型卡：… had p.p. before …');
  });

  test('加單字卡時 Gemini 補齊欄位；原形已經有卡就不重複加', async ({ page }) => {
    await withKey(page);
    const reader = await importBook(page);
    await tapWord(reader, 'storm');
    const sheet = reader.getByRole('region', { name: '單字解釋' });
    await sheet.getByRole('button', { name: /^同意/ }).click();
    await expect(sheet.locator('.sheet-zh')).toBeVisible();
    const card = { word: 'storm', ipa: '/stɔːm/', pos: 'n.', en: 'very bad weather', zh: '暴風雨', exampleZh: '譯文', collocations: ['a violent storm'], synonyms: [], topics: ['環境'], band: 5, emojis: ['🌪️', '⛈️'], root: { form: 'storm', zh: '攪動', parts: [{ text: 'storm', zh: '攪動' }], hint: '天空被攪動', links: [{ word: 'stormy', zh: '有暴風雨的' }] } };
    await page.unroute('https://generativelanguage.googleapis.com/**');
    await page.route('https://generativelanguage.googleapis.com/**', (route) => route.fulfill(reply(card)));
    await sheet.getByRole('button', { name: '加入單字卡' }).click();
    await closeNewCard(page, 'storm');
    await expect(sheet.getByRole('status')).toContainText('已加入單字卡：storm 暴風雨');
    await tapWord(reader, 'carried');
    await sheet.getByRole('button', { name: '加入單字卡' }).click();
    await closeNewCard(page, 'storm');
    await expect(sheet.getByRole('status')).toContainText('單字卡裡已經有 storm');

    await reader.getByRole('button', { name: '關閉' }).click();
    await page.goto('./#/cards');
    await page.getByRole('searchbox').fill('storm');
    await page.getByRole('button', { name: /^storm/ }).click();
    await expect(page.getByRole('dialog', { name: '單字卡' }).locator('.art')).toHaveAttribute('src', /tornado/);
    const viewer = page.getByRole('dialog', { name: '單字卡' });
    await viewer.getByRole('button', { name: '看解釋' }).click();
    await expect(viewer).toContainText('天空被攪動');
    await expect(viewer).toContainText('可能有錯');
    await viewer.getByRole('button', { name: '一串一起記' }).click();
    await expect(page.getByRole('dialog', { name: '一串一起記' }).getByRole('button', { name: 'stormy 有暴風雨的' })).toBeVisible();
  });

  test('設定裡換模型，之後的註解改用它；可以重新註解同一段', async ({ page }) => {
    await withKey(page);
    const models: string[] = [];
    let zh = '第一次';
    await page.unroute('https://generativelanguage.googleapis.com/**');
    await page.route('https://generativelanguage.googleapis.com/**', async (route) => {
      models.push(route.request().url().match(/models\/(.+):/)![1]!);
      await route.fulfill(reply({ units: [`*storm|${zh}|n.`], hard: [] }));
    });
    const reader = await importBook(page);
    await tapWord(reader, 'storm');
    const sheet = reader.getByRole('region', { name: '單字解釋' });
    await sheet.getByRole('button', { name: /^同意/ }).click();
    await expect(sheet.locator('.sheet-zh')).toHaveText('第一次');

    await page.goto('./#/settings');
    await page.getByRole('radio', { name: /Flash-Lite/ }).check();
    await page.goto('./#/read');
    await page.getByRole('button', { name: /^The Harbour/ }).click();
    await tapWord(reader, 'storm');
    await expect(sheet.locator('.sheet-zh')).toHaveText('第一次');
    zh = '第二次';
    await sheet.getByRole('button', { name: '重新註解這段' }).click();
    await expect(sheet.locator('.sheet-zh')).toHaveText('第二次');
    expect(models).toEqual(['gemini-helium', 'gemini-3.5-flash-lite']);
  });

  test('金鑰錯誤時說明原因，可以重試', async ({ page }) => {
    await withKey(page);
    await page.unroute('https://generativelanguage.googleapis.com/**');
    let broken = true;
    await page.route('https://generativelanguage.googleapis.com/**', (route) =>
      route.fulfill(broken ? { status: 400, json: { error: { details: [{ reason: 'API_KEY_INVALID' }] } } } : reply(note)),
    );
    const reader = await importBook(page);
    await tapWord(reader, 'storm');
    const sheet = reader.getByRole('region', { name: '單字解釋' });
    await sheet.getByRole('button', { name: /^同意/ }).click();
    await expect(sheet.getByRole('alert')).toContainText('不接受這把金鑰');
    broken = false;
    await sheet.getByRole('button', { name: '再試一次' }).click();
    await expect(sheet.locator('.sheet-zh')).toHaveText('storm 的意思');
  });
});

test('貼上文章後直接開始讀', async ({ page }) => {
  await page.goto('./#/read');
  await page.getByRole('button', { name: '貼上文章' }).click();
  await page.getByLabel(/第一行放標題/).fill(`Storm Warning\n\n${SENTENCE}`);
  await page.getByRole('button', { name: '開始讀' }).click();
  const reader = page.getByRole('dialog', { name: '閱讀' });
  await expect(reader.getByRole('heading', { name: 'Storm Warning' })).toBeVisible();
  await expect(reader.getByText(SENTENCE)).toBeVisible();
});

test('壞掉的檔案說明原因', async ({ page }) => {
  await page.goto('./#/read');
  await page.locator('input[type=file]').setInputFiles({ name: 'x.epub', mimeType: 'application/epub+zip', buffer: Buffer.from('nope') });
  await expect(page.getByRole('alert')).toContainText('不是 EPUB');
});

test('匯入的文章自動標主題，可以改；讀完後文章庫顯示讀過哪個主題', async ({ page }) => {
  await page.goto('./#/read');
  await page.getByRole('button', { name: '貼上文章' }).click();
  await page.locator('#pasted').fill('Coral at Risk\n\nWarming oceans are killing coral. Pollution and carbon emissions harm fish and other species.\n\nForests and rivers suffer too.');
  await page.getByRole('button', { name: '開始讀' }).click();
  const reader = page.getByRole('dialog', { name: '閱讀' });
  await expect(reader).toContainText('Warming oceans');
  await page.waitForTimeout(700); // 停下來 0.4 秒後才記錄讀到哪裡
  await reader.getByRole('button', { name: '關閉' }).click();
  const topic = page.getByRole('combobox', { name: 'Coral at Risk 的主題' });
  await expect(topic).toHaveValue('環境');
  await expect(page.getByRole('link', { name: '查 Coral at Risk 的出處' })).toHaveAttribute('href', /google\.com\/search\?q=%22Coral\+at\+Risk%22$/);
  await topic.selectOption('科技');
  await page.reload();
  await expect(topic).toHaveValue('科技');
  await page.getByText('文章庫', { exact: true }).click();
  await expect(page.getByRole('radio', { name: '科技，讀過 1 篇' })).toBeAttached();
  await expect(page.getByRole('radio', { name: '環境，讀過 0 篇' })).toBeAttached();
});
