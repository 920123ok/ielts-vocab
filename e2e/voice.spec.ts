import { expect, test, type Page } from '@playwright/test';

/** 0.1 秒的無聲 PCM，切成兩段。 */
const sound = () => {
  const event = `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/l16', data: Buffer.alloc(2400).toString('base64') } }] } }] })}

`;
  return event + event;
};
async function fakeGemini(page: Page, fail = false) {
  const asked: { voice: string; text: string; model: string }[] = [];
  const made: string[] = [];
  await page.addInitScript(() => localStorage.setItem('gemini-key', 'test-key'));
  await page.route('https://generativelanguage.googleapis.com/**', (route) => {
    if (route.request().method() === 'DELETE') return route.fulfill({ json: {} });
    if (route.request().url().includes('/voices') && route.request().method() === 'POST') {
      made.push(route.request().postDataJSON().voice.prompted.input);
      return route.fulfill({ json: { id: `voice_${made.length}` } });
    }
    if (route.request().url().includes('/voices')) return route.fulfill({ json: { voices: [{ id: 'aussie', language_code: 'en-AU', region_code: 'AU', accent: 'Australian' }] } });
    const { contents, generationConfig } = route.request().postDataJSON();
    asked.push({ voice: generationConfig.speechConfig.voiceConfig.voice, text: contents[0].parts[0].text, model: /models\/([^:]+)/.exec(route.request().url())![1]! });
    return fail ? route.fulfill({ status: 429, json: { error: { status: 'RESOURCE_EXHAUSTED' } } }) : route.fulfill({ contentType: 'text/event-stream', body: sound() });
  });
  return { asked, made };
}

test('Gemini 口音：聲音庫有的直接用，沒有的做一個；唸過的不再問', async ({ page }) => {
  const { asked, made } = await fakeGemini(page);
  await page.goto('./#/settings');
  const voices = page.getByRole('group', { name: 'Gemini 真人感語音' });
  await voices.getByText('澳洲').click();
  await expect.poll(() => asked.length).toBe(1);
  expect(asked[0]!.voice).toBe('aussie');
  await voices.getByText('印度', { exact: true }).click();
  await expect.poll(() => asked.length).toBe(2);
  expect(asked[1]!.voice).toBe('voice_1');
  expect(made[0]).toContain('Indian');
  await expect(page.locator('.voice[data-speaking="true"]')).toHaveCount(0);
  await voices.getByText('澳洲').click();
  await page.waitForTimeout(400);
  expect(asked).toHaveLength(2);
});

test('預設用快的模型；選音質優先才換', async ({ page }) => {
  const { asked } = await fakeGemini(page);
  await page.goto('./#/settings');
  const voices = page.getByRole('group', { name: 'Gemini 真人感語音' });
  await voices.getByText('澳洲').click();
  await expect.poll(() => asked[0]?.model).toContain('lite');
  await voices.getByText('音質優先').click();
  await voices.getByText('澳洲').click();
  await expect.poll(() => asked[1]?.model).toBe('gemini-3.8-flash-tts');
});

test('複習時先準備好這張和下一張；按播放不再問', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('prefs', JSON.stringify({ voice: 'mix' })));
  const { asked } = await fakeGemini(page);
  await page.goto('./');
  await page.getByRole('button', { name: /^開始/ }).click();
  await expect.poll(() => asked.length).toBe(2);
  const word = (await page.locator('.headword').textContent())!;
  expect(asked.map(({ text }) => text)).toContain(word);
  await page.getByRole('button', { name: `播放 ${word}` }).click();
  await page.waitForTimeout(500);
  expect(asked).toHaveLength(2);
  await page.getByRole('button', { name: /^看答案/ }).click();
  await expect.poll(() => asked.length).toBe(3);
});

test('聲音還沒做完就開始播', async ({ page }) => {
  await fakeGemini(page);
  await page.addInitScript(() => {
    const real = window.fetch;
    const log = ((window as unknown as { log: string[] }).log = []) as string[];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      log.push('播');
      return start.apply(this, args);
    };
    window.fetch = async (url, init) => {
      if (!String(url).includes('streamGenerateContent')) return real(url, init);
      const event = new TextEncoder().encode(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { data: btoa('\0'.repeat(4800)) } }] } }] })}\n\n`);
      return new Response(new ReadableStream({
        async start(controller) {
          controller.enqueue(event);
          await new Promise((done) => setTimeout(done, 1500));
          log.push('做完');
          controller.enqueue(event);
          controller.close();
        },
      }));
    };
  });
  await page.goto('./#/settings');
  await page.getByRole('group', { name: 'Gemini 真人感語音' }).getByText('澳洲').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { log: string[] }).log)).toEqual(['播', '做完', '播']);
  await expect(page.locator('.voice[data-speaking="true"]')).toHaveCount(0);
});

test('描述一個聲音：做好後能選、重開還在、能刪除', async ({ page }) => {
  const { asked, made } = await fakeGemini(page);
  await page.goto('./#/settings');
  await page.getByText('用文字描述聲音').click();
  await page.getByRole('button', { name: '遊戲實況主' }).click();
  await page.getByRole('button', { name: '做出這個聲音' }).click();
  await expect(page.getByRole('status').filter({ hasText: '做好了' })).toBeVisible();
  expect(made[0]).toContain('streamer');
  await page.reload();
  await page.getByRole('radio', { name: /遊戲實況主/ }).click();
  await expect.poll(() => asked[0]?.voice).toBe('voice_1');
  await page.getByRole('button', { name: '刪除 遊戲實況主' }).click();
  await expect(page.getByRole('radio', { name: /遊戲實況主/ })).toHaveCount(0);
  await expect(page.getByRole('radio', { name: /英國/ })).toBeChecked();
});

test('用量到上限時說明原因', async ({ page }) => {
  await fakeGemini(page, true);
  await page.goto('./#/settings');
  await page.getByRole('group', { name: 'Gemini 真人感語音' }).getByText('南非').click();
  await expect(page.getByRole('alert')).toContainText('用量到上限');
});

test('Chrome 內建翻譯：按了才翻；不支援時沒有按鈕', async ({ page }) => {
  const open = async () => {
    await page.goto('./#/read');
    await page.getByText('我的書').click();
    await page.getByRole('button', { name: /^Why cities/ }).click();
    await expect(page.locator('[data-block="1"]')).toBeVisible();
  };
  await page.addInitScript(() => {
    if (localStorage.getItem('no-translator')) return void Reflect.deleteProperty(window, 'Translator');
    Object.defineProperty(window, 'Translator', { configurable: true, value: { availability: async () => 'downloadable', create: async () => ({ translate: async (text: string) => `譯文 ${text.length}` }) } });
  });
  await open();
  await page.getByRole('button', { name: '翻譯這段' }).first().click();
  await expect(page.locator('.page .local-zh')).toHaveText(/^譯文 \d+$/);
  await page.evaluate(() => localStorage.setItem('no-translator', '1'));
  await page.reload();
  await open();
  await expect(page.getByRole('button', { name: '翻譯這段' })).toHaveCount(0);
});

test('選雅思 4 種輪流會試聽，重開還在', async ({ page }) => {
  const { asked } = await fakeGemini(page);
  await page.goto('./#/settings');
  await page.getByRole('radio', { name: /雅思 4 種/ }).click();
  await expect(page.getByRole('radio', { name: /全部 8 種/ })).not.toBeChecked();
  await expect.poll(() => asked.length).toBe(1);
  await page.reload();
  await expect(page.getByRole('radio', { name: /雅思 4 種/ })).toBeChecked();
});

test('在 AI Studio 用錄音做好的聲音，貼編號就能用；刪除不動 Google 上的', async ({ page }) => {
  const { asked } = await fakeGemini(page);
  const deleted: string[] = [];
  page.on('request', (request) => void (request.method() === 'DELETE' && deleted.push(request.url())));
  await page.goto('./#/settings');
  await page.getByText('用錄音做聲音').click();
  await expect(page.getByRole('link', { name: '到 Google AI Studio 上傳' })).toBeVisible();
  await page.locator('#linked-name').fill('我的聲音');
  await page.locator('#linked-code').fill('voice_abc123');
  await page.getByRole('button', { name: '加入', exact: true }).click();
  await page.getByRole('radio', { name: /我的聲音/ }).click();
  await expect.poll(() => asked[0]?.voice).toBe('voice_abc123');
  await page.getByRole('button', { name: '刪除 我的聲音' }).click();
  await expect(page.getByRole('radio', { name: /我的聲音/ })).toHaveCount(0);
  expect(deleted).toEqual([]);
});
