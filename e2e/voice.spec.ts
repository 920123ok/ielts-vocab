import { expect, test, type Page } from '@playwright/test';

/** 0.1 秒的無聲 WAV。 */
const wav = () => {
  const data = Buffer.alloc(44 + 4800);
  data.write('RIFF', 0); data.writeUInt32LE(36 + 4800, 4); data.write('WAVEfmt ', 8); data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22); data.writeUInt32LE(24000, 24); data.writeUInt32LE(48000, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34);
  data.write('data', 36); data.writeUInt32LE(4800, 40);
  return data.toString('base64');
};
async function fakeGemini(page: Page, fail = false) {
  const asked: { voice: string; text: string }[] = [];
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
    asked.push({ voice: generationConfig.speechConfig.voiceConfig.voice, text: contents[0].parts[0].text });
    return fail ? route.fulfill({ status: 429, json: { error: { status: 'RESOURCE_EXHAUSTED' } } }) : route.fulfill({ json: { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/wav', data: wav() } }] } }] } });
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

test('描述一個聲音：做好後能選、重開還在、能刪除', async ({ page }) => {
  const { asked, made } = await fakeGemini(page);
  await page.goto('./#/settings');
  await page.getByText('做一個自己的聲音').click();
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
