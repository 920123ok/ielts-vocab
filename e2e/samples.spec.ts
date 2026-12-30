import { expect, test, type Page } from '@playwright/test';

async function shelf(page: Page, name: '聽力' | '寫作') {
  await page.goto('./#/read');
  await page.getByText(name, { exact: true }).click();
}

test('寫作一打開就有範文，讀得懂、填得完、照架構寫', async ({ page }) => {
  await shelf(page, '寫作');
  const examples = page.getByRole('list', { name: '範例' });
  await expect(examples.getByRole('button').first()).toBeVisible();
  expect(await examples.getByRole('listitem').count()).toBeGreaterThan(20);
  await page.getByRole('group', { name: '題型' }).getByText('Task 1', { exact: true }).click();
  await page.getByRole('group', { name: '主題' }).getByText('文化', { exact: true }).click();
  await examples.getByRole('button').click();

  const room = page.getByRole('dialog', { name: '範文' });
  await room.getByRole('button', { name: 'broken down by' }).click();
  await expect(room.getByText('依⋯細分')).toBeVisible();
  await room.getByText('填空', { exact: true }).click();
  const choices = room.locator('.word-bank');
  await expect(choices).toHaveAccessibleName(/第 1 格/);
  await choices.getByRole('button', { name: 'spread fairly evenly' }).click();
  await expect(choices.getByRole('button', { name: 'spread fairly evenly' })).toBeDisabled();
  for (const answer of ['broken down by', 'It is also clear that', 'across the three groups combined', 'the highest figure in the table', 'spread fairly evenly', 'The pattern for the over-60s was different', 'the most frequent visitors to events']) {
    await choices.getByRole('button', { name: answer }).click();
  }
  await expect(room.getByRole('status')).toHaveText('6 / 7 一次答對');

  await room.getByRole('button', { name: '換你寫' }).click();

  const field = page.getByRole('dialog', { name: '寫作' }).getByRole('textbox', { name: '作文' });
  await expect(field).toHaveValue(/^The table shows …, broken down by … and …\n\nOverall/);
  // 沒動過就關掉，不留一篇只有架構的
  await page.getByRole('dialog', { name: '寫作' }).getByRole('button', { name: '關閉' }).click();
  await expect(page.getByRole('list', { name: '我的作文' })).toHaveCount(0);
});

test('範文裡點一個字會查字典', async ({ page }) => {
  await shelf(page, '寫作');
  await page.getByRole('list', { name: '範例' }).getByRole('button', { name: /環保該靠個人/ }).click();
  const room = page.getByRole('dialog', { name: '範文' });
  const at = await room.locator('article p span').filter({ hasText: 'ordinary people' }).evaluate((span) => {
    const text = span.firstChild!;
    const start = text.textContent!.indexOf('ordinary');
    const range = document.createRange();
    range.setStart(text, start);
    range.setEnd(text, start + 8);
    const box = range.getBoundingClientRect();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  });
  await page.mouse.click(at.x, at.y);
  await expect(room.getByRole('region', { name: '單字解釋' }).locator('.word')).toHaveText('ordinary');
});

test('別人的作文拿來改，改過才留下來', async ({ page }) => {
  await shelf(page, '寫作');
  await page.getByText('改作文', { exact: true }).click();
  await page.getByRole('list', { name: '範例' }).getByRole('button', { name: /第一印象/ }).click();
  const room = page.getByRole('dialog', { name: '寫作' });
  const field = room.getByRole('textbox', { name: '作文' });
  await expect(field).not.toHaveValue('');
  await field.press('ControlOrMeta+End');
  await field.pressSequentially(' Done.');
  await room.getByRole('button', { name: '關閉' }).click();
  await expect(page.getByRole('list', { name: '我的作文' }).getByRole('listitem')).toHaveCount(1);
  await expect(page.getByRole('list', { name: '範例' }).getByText('改過')).toBeVisible();
});

test('聽力一打開就有示範，點了就能播，回來看得到練到哪', async ({ page }) => {
  await shelf(page, '聽力');
  const list = page.getByRole('list', { name: '聽力示範' });
  await expect(list.getByRole('button').first()).toBeVisible();
  expect(await list.getByRole('listitem').count()).toBeGreaterThan(20);
  await page.getByText('雅思題型', { exact: true }).click();
  await expect(list.getByRole('listitem')).toHaveCount(52);
  await list.getByRole('button', { name: /Renting a Flat/ }).click();
  const room = page.getByRole('dialog', { name: '聽力' });
  await expect(room.getByRole('button', { name: '對答案' })).toBeVisible();
  await room.getByText('聽', { exact: true }).click();
  await expect(room).toContainText('Good morning, Harbour Lettings');
  await expect.poll(() => room.locator('video').evaluate((audio: HTMLVideoElement) => audio.duration)).toBeGreaterThan(90);
  await room.getByRole('button', { name: '關閉' }).click();
  await expect(list.getByRole('button', { name: /Renting a Flat/ })).toContainText('練到第 1 句');
  await expect(page.getByRole('list', { name: '我的素材' })).toHaveCount(0);
});

test('填空可以按數字鍵作答', async ({ page }) => {
  await shelf(page, '寫作');
  await page.getByRole('list', { name: '範例' }).getByRole('button', { name: /環保該靠個人/ }).click();
  const room = page.getByRole('dialog', { name: '範文' });
  await room.getByText('填空', { exact: true }).click();
  await expect(room.locator('.word-bank')).toHaveAccessibleName(/第 1 格/);
  const names = await room.locator('.word-bank button').evaluateAll((buttons) => buttons.map((button) => button.firstChild!.textContent));
  await page.keyboard.press(String(names.indexOf('It is often claimed that') + 1));
  await expect(room.locator('.word-bank')).toHaveAccessibleName(/第 2 格/);
});

test('聽力可以作答、對答案、重聽有答案的那一句，關掉再開還在', async ({ page }) => {
  await shelf(page, '聽力');
  await page.getByText('雅思題型', { exact: true }).click();
  const item = page.getByRole('list', { name: '聽力示範' }).getByRole('button', { name: /Welcome to the Transport Museum/ });
  await expect(item).toContainText('10 題');
  await item.click();
  const room = page.getByRole('dialog', { name: '聽力' });
  // 作答時看不到逐字稿
  await expect(room).not.toContainText('Good morning, everyone');
  await room.getByText('a tram depot').click();
  await room.getByText('the green tram').click();
  await room.getByLabel('第 4 題').selectOption('café');
  await room.getByLabel('第 8 題').fill('City travel.');
  // Enter 跳下一格，不會交卷
  await page.keyboard.press('Enter');
  await expect(room.getByLabel('第 9 題')).toBeFocused();
  await page.keyboard.type('front gate');
  await room.getByRole('button', { name: '關閉' }).click();
  await page.reload();
  await page.getByText('聽力', { exact: true }).click();
  await item.click();
  await expect(room.getByLabel('第 9 題')).toHaveValue('front gate');
  await room.getByRole('button', { name: '對答案' }).click();
  await expect(room.getByRole('status')).toHaveText('3 / 10 答對');
  await expect(room).toContainText('back gate');
  await room.getByRole('button', { name: '重聽第 9 題的答案' }).click();
  await expect.poll(() => room.locator('video').evaluate((audio: HTMLVideoElement) => audio.currentTime)).toBeGreaterThan(60);
  await room.getByRole('button', { name: '關閉' }).click();
  await expect(item).toContainText('答對 3 / 10');
});
