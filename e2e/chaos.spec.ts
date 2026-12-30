import { expect, test } from '@playwright/test';

/** 固定的亂數，出錯時可以重現。 */
function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}
const KEYS = ['Enter', 'Enter', 'Escape', 'Tab', 'Space', 'ArrowLeft', 'ArrowRight', 'Backspace', '/', '1', 'a'];

for (const [index, start] of ['today', 'read:文章庫', 'read:我的書', 'read:寫作', 'read:聽力', 'cards', 'stats', 'settings'].entries()) {
  test(`亂點亂按也不會壞：${start}`, async ({ page }) => {
    test.setTimeout(60_000);
    const broken: string[] = [];
    page.on('pageerror', (error) => broken.push(error.stack ?? error.message));
    const next = random(index + 7 + 100 * Number(process.env['CHAOS'] ?? 0));
    page.on('dialog', (dialog) => void (next() < 0.5 ? dialog.accept() : dialog.dismiss()).catch(() => {}));
    page.on('popup', (popup) => void popup.close());
    // 只測自己的程式，外面的網站不連
    await page.route(/^https:/, (route) => route.abort());
    // 按到同步會整頁去 Google 登入：回 204，瀏覽器就留在原頁繼續亂按
    await page.route(/^https:\/\/accounts\.google\.com\//, (route) => route.fulfill({ status: 204 }));
    const [tab, shelf] = start.split(':');
    await page.goto(`./#/${tab}`);
    if (shelf) await page.getByText(shelf, { exact: true }).click();
    await expect(page.locator('main')).toBeVisible();
    const did: string[] = [];
    for (let step = 0; step < 120; step++) {
      const what = next();
      if (what < 0.25) {
        const key = KEYS[Math.floor(next() * KEYS.length)]!;
        did.push(key);
        await page.keyboard.press(key);
      } else if (what < 0.29) {
        did.push('上一頁');
        await page.goBack().catch(() => {});
        // 一路退出 app 的話，再打開一次
        if (!page.url().includes('/ielts-vocab/')) await page.goto(`./#/${tab}`);
      } else {
        // 點畫面上看得到的某個按鈕，有時連點
        did.push(await page.evaluate(([pick, twice]) => {
          const top = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document;
          const all = [...top.querySelectorAll<HTMLElement>('button, a[href^="#"], [role=button], input[type=radio], input[type=checkbox], summary')].filter((one) => one.checkVisibility() && !(one as HTMLButtonElement).disabled);
          const one = all[Math.floor(pick! * all.length)];
          if (!one) return '沒有東西可點';
          const name = (one.getAttribute('aria-label') ?? one.textContent ?? one.id).slice(0, 24);
          for (let time = 0; time < (twice! < 0.25 ? 3 : 1); time++) one.click();
          return name;
        }, [next(), next()] as const));
      }
      if (step % 10 === 0) await page.waitForTimeout(60);
      expect(broken, did.join(' › ')).toEqual([]);
    }
    // 亂按完，重開還是好的
    await page.goto('./#/cards');
    await page.reload();
    await expect(page.locator('main')).toContainText(/\S/);
    expect(broken, did.join(' › ')).toEqual([]);
  });
}
