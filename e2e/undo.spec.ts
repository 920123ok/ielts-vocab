import { expect, test } from '@playwright/test';

test('復原一定回到剛才那張，就算別張已經到時間', async ({ page }) => {
  await page.clock.install();
  await page.goto('./');
  await page.getByRole('button', { name: /^開始複習/ }).click();
  const review = page.getByRole('dialog', { name: '每日複習' });
  const word = review.locator('.slider:not(.copy) .headword');
  const rate = async (name: RegExp) => {
    await page.keyboard.press('Enter');
    const before = await word.textContent();
    await review.getByRole('button', { name }).click();
    await expect(word).not.toHaveText(before!);
    return before!;
  };
  const first = await rate(/^重來/);
  const second = await rate(/^困難/);
  await page.clock.fastForward('02:00'); // 重來的那張到時間了，會排到最前面
  await review.getByRole('button', { name: '復原' }).click();
  await expect(word).toHaveText(second);
  await review.getByRole('button', { name: '復原' }).click();
  await expect(word).toHaveText(first);
  await expect(review.getByRole('button', { name: '復原' })).toBeDisabled();
});

test('評分還在存的時候按復原，存完就復原', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /^開始複習/ }).click();
  const review = page.getByRole('dialog', { name: '每日複習' });
  const word = review.locator('.slider:not(.copy) .headword');
  const first = (await word.textContent())!;
  await page.keyboard.press('Enter');
  await review.getByRole('button', { name: /^困難/ }).click();
  await expect(word).not.toHaveText(first);
  const second = (await word.textContent())!;
  await page.keyboard.press('Enter');
  await review.getByRole('button', { name: /^困難/ }).evaluate((button: HTMLElement) => {
    button.click();
    [...document.querySelectorAll<HTMLElement>('dialog[open] header button')].find((one) => one.textContent!.startsWith('復原'))!.click();
  });
  await expect(review.getByRole('button', { name: /^看答案/ })).toBeVisible();
  await expect(word).toHaveText(second);
});
