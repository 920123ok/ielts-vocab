import { expect, test } from '@playwright/test';

test('在月曆挑一場考試，設成考試日，今日頁開始倒數', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 0, 5, 9));
  await page.goto('./#/settings');
  await page.getByRole('button', { name: '看考試月曆' }).click();
  const calendar = page.getByRole('dialog', { name: '考試月曆' });
  await calendar.getByText('高雄', { exact: true }).click();
  await expect(calendar.getByRole('region')).toHaveCount(3);
  // 1/8 考前三天正好是今天，還能報；1/6 已經截止
  await expect(calendar.getByRole('button', { name: '1/8（五）有考試，待確認' })).toBeVisible();
  await expect(calendar.getByRole('button', { name: /^1\/6/ })).toHaveCount(0);
  await calendar.getByRole('button', { name: '1/30（六）有考試', exact: true }).click();
  await expect(calendar.getByRole('status')).toContainText('最晚 1/27（三）報名');
  await expect(calendar.getByRole('row', { selected: true })).toContainText('2/1（一）');
  await calendar.getByRole('button', { name: '設為考試日' }).click();
  await calendar.getByRole('button', { name: '關閉' }).click();
  await expect(page.getByLabel('考試日期')).toHaveValue('2027-01-30');
  await page.goto('./#/');
  await expect(page.getByText('距離考試 25 天')).toBeVisible();
});
