import { expect, test, type Page } from '@playwright/test';

/** 攔下播放，記錄播了哪個錄音或系統語音唸了什麼。 */
async function recordAudio(page: Page) {
  await page.addInitScript(() => {
    const heard: string[] = [];
    Object.assign(window, { heard });
    const original = window.fetch;
    window.fetch = (input, init) => {
      const url = String(input);
      if (url.includes('/audio/')) heard.push(url.replace(/.*\/audio\//, ''));
      return original(input, init);
    };
    HTMLMediaElement.prototype.play = async () => {};
    speechSynthesis.speak = (u) => void heard.push(`system:${u.lang}:${u.text}`);
  });
}
const heard = (page: Page) => page.evaluate(() => (window as unknown as { heard: string[] }).heard);

test('搜尋、看解釋、換下一張', async ({ page }) => {
  await page.goto('./#/cards');
  await expect(page.getByRole('status')).toHaveText('50 張');
  await page.getByRole('searchbox', { name: '搜尋卡片' }).fill('減輕');
  await expect(page.getByRole('status')).toHaveText('2 張');
  await page.getByRole('button', { name: /^alleviate/ }).click();
  const viewer = page.getByRole('dialog', { name: '單字卡' });
  await expect(viewer.getByText('1 / 2')).toBeVisible();
  await viewer.getByRole('button', { name: '看解釋' }).click();
  await expect(viewer.locator('.slider:not(.copy) .face')).toHaveAttribute('data-open', 'true');
  await expect(viewer.locator('.slider:not(.copy)').getByText('增聘護理師可以緩解急診室的壓力。')).toBeVisible();
  await viewer.getByRole('button', { name: '下一張' }).click();
  await expect(viewer.locator('.slider:not(.copy) .headword')).toHaveText('mitigate');
  await expect(viewer.locator('.slider:not(.copy) .face')).toHaveAttribute('data-open', 'false');
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
});

test('手指左滑換張，點一下看解釋', async ({ page }) => {
  await page.goto('./#/cards');
  await page.getByRole('button', { name: /^affluent/ }).click();
  const viewer = page.getByRole('dialog', { name: '單字卡' });
  const box = (await viewer.locator('.stage').boundingBox())!;
  const y = box.y + box.height * 0.8;
  await page.mouse.move(box.x + box.width * 0.8, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.2, y, { steps: 5 });
  await page.mouse.up();
  await expect(viewer.getByText('2 / 50')).toBeVisible();
  await page.mouse.click(box.x + box.width / 2, y);
  await expect(viewer.locator('.slider:not(.copy) .face')).toHaveAttribute('data-open', 'true');
});

test('任何分頁都能用快捷鍵快速搜尋，拼錯也找得到', async ({ page }) => {
  await page.goto('./#/stats');
  await page.waitForLoadState('networkidle');
  await page.keyboard.press('/');
  const input = page.getByRole('combobox', { name: '快速搜尋' });
  await expect(input).toBeFocused();
  await input.fill('ubiquitious');
  await expect(page.getByRole('option')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: '單字卡' }).locator('.slider:not(.copy) .headword')).toHaveText('ubiquitous');
});

test('預設播內建英式錄音，選了別的聲音會記住', async ({ page }) => {
  await recordAudio(page);
  await page.goto('./#/cards');
  await page.getByRole('button', { name: '播放 mitigate' }).click();
  await expect.poll(() => heard(page)).toEqual(['bf_emma/mitigate.mp3']);
  await page.goto('./#/settings');
  await page.getByRole('radio', { name: /George/ }).click();
  await expect.poll(async () => (await heard(page)).at(-1)).toBe('bm_george/mitigate.example.mp3');
  await page.reload();
  await expect(page.getByRole('radio', { name: /George/ })).toBeChecked();
});

test('改設定後立刻重開，設定不會遺失', async ({ page }) => {
  await page.goto('./#/settings');
  const reloaded = page.waitForEvent('load');
  await page.getByRole('radio', { name: /George/ }).evaluate((radio: HTMLInputElement) => {
    radio.click();
    location.reload();
  });
  await reloaded;
  await expect(page.getByRole('radio', { name: /George/ })).toBeChecked({ timeout: 2000 });
});

test('斷網重開後，卡片和錄音都還在', async ({ page, context }) => {
  await page.goto('./#/settings');
  await expect(page.getByText('可以離線使用')).toBeVisible();
  await context.setOffline(true);
  await page.close();
  const reopened = await context.newPage();
  await recordAudio(reopened);
  await reopened.goto('./#/cards');
  await expect(reopened.getByRole('status')).toHaveText('50 張');
  const status = await reopened.evaluate(async () => (await fetch('/ielts-vocab/audio/bf_emma/mitigate.mp3')).status);
  expect(status).toBe(200);
});

test('卡片畫面不會左右捲動', async ({ page }) => {
  await page.goto('./#/cards');
  await page.getByRole('button', { name: /^affluent/ }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('設定裡關掉提示、打開自動發音：卡片上沒有，一出現就唸，換張再唸；重開還在', async ({ page }) => {
  await recordAudio(page);
  await page.goto('./#/cards');
  const open = () => page.getByRole('button', { name: /^affluent/ }).click();
  const viewer = page.getByRole('dialog', { name: '單字卡' });
  const card = viewer.locator('.slider:not(.copy)');
  await open();
  await expect(card.locator('.art')).toBeVisible();
  expect(await heard(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await page.goto('./#/settings');
  await page.getByRole('switch', { name: '自動發音' }).check();
  await page.getByRole('switch', { name: '顯示提示' }).uncheck();
  await page.goto('./#/cards');
  await page.reload();
  await open();
  await expect.poll(() => heard(page)).toHaveLength(1);
  await expect(card.locator('.art')).toHaveCount(0);
  await viewer.getByRole('button', { name: '看解釋' }).click();
  await viewer.getByRole('button', { name: '下一張' }).click();
  await expect.poll(() => heard(page)).toHaveLength(2);
});
