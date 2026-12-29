import { expect, test } from '@playwright/test';

test('換配色和排版，重開還在', async ({ page }) => {
  await page.goto('./#/settings');
  const before = await page.locator('.shell').evaluate((shell) => getComputedStyle(shell).backgroundColor);
  await page.getByText('夜讀').click();
  await page.getByText(/^報章/).click();
  await page.getByRole('group', { name: '明暗' }).getByText('常暗').click();
  await expect(page.locator('.shell')).not.toHaveCSS('background-color', before);

  await page.goto('./#/cards');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
  await page.getByRole('button', { name: /^infrastructure/ }).click();
  // 圖在右上，單字靠左
  const [picture, word, face] = await Promise.all(['.face .art', '.headword', '.face'].map((part) => page.locator(part).boundingBox()));
  expect(picture!.x).toBeGreaterThan(face!.x + face!.width / 2);
  expect(picture!.y).toBeLessThan(word!.y);
  expect(word!.x).toBeLessThan(face!.x + 40);
});

test('疊卡：評分後翻完的卡甩出去，下一張接上', async ({ page }) => {
  await page.goto('./#/settings');
  await page.getByText(/^疊卡/).click();
  await page.goto('./');
  await page.getByRole('button', { name: '開始複習' }).click();
  const review = page.getByRole('dialog', { name: '每日複習' });
  const first = await review.locator('.slider:not(.copy) .headword').textContent();
  await review.getByRole('button', { name: '看答案' }).click();
  await page.evaluate(() => {
    const seen = new MutationObserver(() => document.querySelector('.tossed') && Object.assign(window, { tossed: document.querySelector('.tossed .headword')!.textContent }));
    seen.observe(document.body, { childList: true, subtree: true });
  });
  await review.getByRole('button', { name: /^記得/ }).click();
  await expect(review.locator('.slider:not(.copy) .headword')).not.toHaveText(first!);
  await expect(review.locator('.tossed')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { tossed: string }).tossed)).toBe(first);
});

test('開關燈：深色模式的手機按一下就是白底，再按變暗，再按回自動', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./#/settings');
  await page.getByText('夜讀').click();
  await page.goto('./#/today');
  const shell = page.locator('.shell');
  const lamp = page.getByRole('button', { name: /^明暗/ });
  await expect(lamp).toHaveText('自動');
  await expect(shell).toHaveCSS('background-color', 'rgb(42, 30, 51)');
  await lamp.click();
  await expect(shell).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await page.reload();
  await expect(shell).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await lamp.click();
  await expect(lamp).toHaveText('暗');
  await expect(shell).toHaveCSS('background-color', 'rgb(42, 30, 51)');
  await lamp.click();
  await expect(lamp).toHaveText('自動');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(shell).toHaveCSS('background-color', 'rgb(255, 255, 255)');
});

test('照時間開關燈：拉把手改時間，到點自己換', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 0, 5, 22, 58) });
  await page.goto('./#/settings');
  const html = page.locator('html');
  const choice = page.getByRole('group', { name: '明暗' });
  // 選「常暗」時天空也看得到，一拉把手就改成照時間
  await choice.getByText('常暗').click();
  await expect(html).toHaveAttribute('data-mode', 'dark');
  const on = page.getByRole('slider', { name: '開燈時間' });
  await on.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await expect(choice.getByRole('radio', { name: '自訂' })).toBeChecked();
  await expect(html).toHaveAttribute('data-mode', 'light');
  const sky = page.locator('.sky');
  await expect(sky).toContainText('早上 6 點 開燈，晚上 11 點 關燈');
  await page.clock.runFor(3 * 60_000);
  await expect(html).toHaveAttribute('data-mode', 'dark');

  // 用手拉關燈的把手，往右拉到超過現在的時間，馬上亮回來
  const off = page.getByRole('slider', { name: '關燈時間' });
  await off.evaluate((input) => input.scrollIntoView({ block: 'center' })); // 不要停在底部選單後面
  const box = (await off.boundingBox())!;
  const x = (hour: number) => box.x + 12 + (box.width - 24) * ((hour - 4) / 24);
  const y = box.y + box.height * 0.68; // 把手在下半部，不擋太陽
  await page.mouse.move(x(23), y);
  await page.mouse.down();
  await page.mouse.move(x(25), y, { steps: 5 });
  await page.mouse.up();
  await expect(sky).toContainText('凌晨 1 點 關燈');
  await expect(html).toHaveAttribute('data-mode', 'light');

  // 開燈的把手推過頭，會停在關燈前四小時
  await on.focus();
  await page.keyboard.press('End');
  await expect(sky).toContainText('晚上 9 點 開燈');
  await page.reload();
  await expect(sky).toContainText('晚上 9 點 開燈，凌晨 1 點 關燈');
});

test('太陽和月亮看同一個時間：半夜把關燈拉到早上，月亮就落下，放手也不會跑回來', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 0, 5, 22, 26) });
  await page.addInitScript(() => localStorage.setItem('prefs', JSON.stringify({ look: { mode: 'system', auto: 'clock', on: 240, off: 1380 } })));
  await page.goto('./#/settings');
  /** 中心離頂端多高，0 是頂端；山頂大約在 0.6。 */
  const depth = (name: string) => page.locator(`.sky .${name}`).evaluate((body) => {
    const [own, view] = [body.getBoundingClientRect(), body.closest('.view')!.getBoundingClientRect()];
    return (own.y + own.height / 2 - view.y) / view.height;
  });
  await expect.poll(() => depth('moon')).toBeLessThan(0.4);
  expect(await depth('sun')).toBeGreaterThan(0.8);
  await page.getByRole('slider', { name: '關燈時間' }).fill('480');
  await page.clock.runFor(3000);
  await expect.poll(() => depth('moon')).toBeGreaterThan(0.9);
  expect(await depth('sun')).toBeLessThan(0.5);
});
