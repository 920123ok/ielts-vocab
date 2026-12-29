import { expect, test, type Page } from '@playwright/test';

test.beforeEach(({ page }) => page.addInitScript(() => {
  const buzz: unknown[] = [];
  Object.assign(window, { buzz });
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (pattern: unknown) => buzz.push(pattern) });
}));
const buzzes = (page: Page) => page.evaluate(() => (window as unknown as { buzz: unknown[] }).buzz.length);

test('看答案整張翻過去：轉的時候兩面都在，停下來只剩一張', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '開始複習' }).click();
  const review = page.getByRole('dialog', { name: '每日複習' });
  await review.evaluate((root) => {
    new MutationObserver(() => root.querySelectorAll('.slider.turning').length === 2 && Object.assign(window, { turned: true })).observe(root, { childList: true, subtree: true, attributes: true });
  });
  const before = await buzzes(page);
  await review.getByRole('button', { name: '看答案' }).click();
  await expect(review.locator('.slider')).toHaveCount(1);
  await expect(review.locator('.turning')).toHaveCount(0);
  await expect(review.locator('.slider:not(.copy) .zh')).toBeInViewport();
  expect(await page.evaluate(() => (window as unknown as { turned?: boolean }).turned)).toBe(true);
  await review.getByRole('button', { name: /^記得/ }).click();
  await expect(review.getByRole('button', { name: '看答案' })).toBeVisible();
  await expect(page.locator('.confetti, .copy')).toHaveCount(0);
  expect(await buzzes(page)).toBe(before + 2); // 翻一次、答一次，不多震
});

test('關掉動畫和震動，就真的沒有', async ({ page }) => {
  await page.goto('./#/settings');
  await page.getByRole('group', { name: '動畫' }).getByText('關').click();
  await page.getByRole('switch', { name: /^震動/ }).uncheck();
  const before = await buzzes(page);
  await page.goto('./#/today');
  await page.getByRole('button', { name: '開始複習' }).click();
  const review = page.getByRole('dialog', { name: '每日複習' });
  await review.evaluate((root) => {
    new MutationObserver(() => root.querySelector('.turning, .copy, .confetti') && Object.assign(window, { moved: true })).observe(root, { childList: true, subtree: true, attributes: true });
  });
  await review.getByRole('button', { name: '看答案' }).click();
  await review.getByRole('button', { name: /^記得/ }).click();
  await expect(review.getByRole('button', { name: '看答案' })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { moved?: boolean }).moved)).toBeUndefined();
  expect(await buzzes(page)).toBe(before);
});

test('字型、粗細、螢光筆筆畫換了就看得到，重開還在；音效打開不會出錯', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('./#/settings');
  const look = () => page.locator('.specimen').evaluate((specimen) => {
    const { fontFamily, fontWeight } = getComputedStyle(specimen);
    const { backgroundSize, backgroundImage } = getComputedStyle(specimen.querySelector('.marked')!);
    return { fontFamily, fontWeight, backgroundSize, backgroundImage };
  });
  const before = await look();
  await page.getByText('圓體').click();
  await page.getByRole('group', { name: '英文字粗細' }).getByText('粗', { exact: true }).click();
  await page.getByText('細線').click();
  await page.getByRole('group', { name: '筆畫濃淡' }).getByText('淡', { exact: true }).click();
  await page.getByRole('switch', { name: '音效' }).check();
  await page.reload();
  const after = await look();
  for (const key of Object.keys(before) as (keyof typeof before)[]) expect(after[key], key).not.toBe(before[key]);
  await expect.poll(() => page.evaluate(() => [...document.fonts].filter((font) => font.status === 'loaded').map((font) => font.family))).toContain('Nunito');
  expect(errors).toEqual([]);
});

test('調外觀時預覽一直看得到：手機貼底部，電腦貼頂端', async ({ page, isMobile }) => {
  await page.goto('./#/settings');
  const specimen = page.locator('.specimen');
  const height = page.viewportSize()!.height;
  for (const name of ['英文字型', '螢光筆', '筆畫濃淡']) {
    await page.getByRole('group', { name }).evaluate((group) => group.scrollIntoView({ block: 'center' }));
    await expect(specimen).toBeInViewport({ ratio: 1 });
    const box = (await specimen.boundingBox())!;
    expect(box.y > height / 2).toBe(isMobile);
    const top = await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('.specimen'), { x: box.x + box.width / 2, y: box.y + box.height - 4 });
    expect(top).toBe(true);
  }

  // 換一個選項，那行字會彈一下
  const bounces = () => specimen.locator('.bounce').evaluate((line) => line.getAnimations().length);
  await expect.poll(bounces).toBe(0);
  await page.getByRole('group', { name: '筆畫濃淡' }).getByText('淡', { exact: true }).click();
  await expect.poll(bounces, { intervals: [20] }).toBe(1);
});
