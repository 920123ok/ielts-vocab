import { expect, test, type Page } from '@playwright/test';

const MORNING = new Date(2027, 0, 5, 9);

/** 學一個新字並按重來，下一次出現就會照指定的方式考。 */
async function again(page: Page, prefs: object) {
  await page.clock.setFixedTime(MORNING);
  await page.addInitScript((value) => {
    if (!localStorage.getItem('prefs')) localStorage.setItem('prefs', JSON.stringify(value));
  }, { newLimit: 1, ...prefs });
  await page.goto('./');
  await page.getByRole('button', { name: '開始複習' }).click();
  const review = page.getByRole('dialog', { name: '每日複習' });
  const word = await review.locator('.slider:not(.copy) .headword').innerText();
  await review.getByRole('button', { name: '看答案' }).click();
  await review.getByRole('button', { name: /^重來/ }).click();
  return { review, word };
}

test('看中文拼英文：拼錯看得到自己拼的，拼對按 Enter 換下一張', async ({ page }) => {
  const { review, word } = await again(page, { practice: 'spelling' });
  const input = review.getByRole('textbox', { name: '拼出英文' });
  await expect(input).toBeFocused();
  await expect(review.getByText(word)).toHaveCount(0);
  await input.fill('wrongg');
  await input.press('Enter');
  await expect(review.getByText('你拼的是 wrongg')).toBeVisible();
  await expect(review.locator('.slider:not(.copy) .headword')).toHaveText(word);
  await page.keyboard.press('Enter'); // 拼錯時算重來
  await review.getByRole('textbox', { name: '拼出英文' }).fill(` ${word.toUpperCase()} `);
  await review.getByRole('button', { name: /^檢查/ }).click();
  await expect(review.getByText('答對了')).toBeVisible();
  await review.getByRole('button', { name: /^簡單/ }).click();
  await expect(review.getByText('今天做完了')).toBeVisible();
});

test('聽發音選字：自動唸一次，數字鍵可以選', async ({ page }) => {
  await page.addInitScript(() => {
    const clips: string[] = [];
    Object.assign(window, { clips });
    const original = window.fetch;
    window.fetch = (input, init) => {
      if (String(input).includes('/audio/')) clips.push(String(input));
      return original(input, init);
    };
    HTMLMediaElement.prototype.play = async () => {};
  });
  const { review, word } = await again(page, { practice: 'listening' });
  const options = review.locator('.options button');
  await expect(options).toHaveCount(4);
  expect(await page.evaluate(() => (window as unknown as { clips: string[] }).clips.length)).toBeGreaterThan(0);
  const words = (await options.allTextContents()).map((text) => text.replace(/\d$/, ''));
  await page.keyboard.press(String(words.indexOf(word) + 1));
  await expect(review.getByText('答對了')).toBeVisible();
  await expect(review.locator('.slider:not(.copy) .headword')).toHaveText(word);
});

test('填考試日期後，今日頁倒數並建議每天幾個新字', async ({ page }) => {
  await page.clock.setFixedTime(MORNING);
  await page.goto('./#/settings');
  await page.getByLabel('考試日期').fill('2027-01-17');
  await page.getByLabel('新卡上限').fill('5');
  await page.getByLabel('新卡上限').press('Tab');
  await page.goto('./#/');
  await expect(page.getByText('距離考試 12 天')).toBeVisible();
  await page.getByRole('button', { name: '改成每天 10 個' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('今天有 10 張卡');
  await expect(page.getByRole('button', { name: /^改成每天/ })).toHaveCount(0);
});

test('報章排版的聽力題，播放鈕在選項上面', async ({ page }) => {
  const { review } = await again(page, { practice: 'listening', look: { theme: 'magazine', mode: 'system', layout: 'press', marker: 'auto' } });
  const [play, options] = await Promise.all(['.question .speak', '.options'].map((part) => review.locator(part).boundingBox()));
  expect(play!.y).toBeLessThan(options!.y);
});

test('自動發音遇到拼字題，答完才唸', async ({ page }) => {
  await page.addInitScript(() => {
    const clips: string[] = [];
    Object.assign(window, { clips });
    const original = window.fetch;
    window.fetch = (input, init) => {
      if (String(input).includes('/audio/')) clips.push(String(input));
      return original(input, init);
    };
    HTMLMediaElement.prototype.play = async () => {};
  });
  const { review } = await again(page, { practice: 'spelling', autoSpeak: true });
  const clips = () => page.evaluate(() => (window as unknown as { clips: string[] }).clips.length);
  await expect(review.getByLabel('拼出英文')).toBeVisible();
  const before = await clips();
  await page.waitForTimeout(300);
  expect(await clips()).toBe(before);
  await review.getByRole('button', { name: '不知道' }).click();
  await expect.poll(clips).toBe(before + 1);
});
