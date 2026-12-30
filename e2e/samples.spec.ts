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
  // 先看到分類，沒有一長串
  await expect(page.getByRole('region', { name: '題型' }).getByRole('button')).toHaveCount(8);
  await expect(page.getByRole('region', { name: '主題' }).getByRole('button')).toHaveCount(7);
  await expect(list).toHaveCount(0);
  await page.getByRole('button', { name: /生活對話/ }).click();
  await expect(list.getByRole('listitem')).toHaveCount(6);
  await list.getByRole('button', { name: /Renting a Flat/ }).click();
  const room = page.getByRole('dialog', { name: '聽力' });
  await expect(room.getByRole('button', { name: '對答案' })).toBeVisible();
  await room.getByText('聽', { exact: true }).click();
  await expect(room).toContainText('Good morning, Harbour Lettings');
  await expect.poll(() => room.locator('video').evaluate((audio: HTMLVideoElement) => audio.duration)).toBeGreaterThan(90);
  await room.getByRole('button', { name: '關閉' }).click();
  await expect(list.getByRole('button', { name: /Renting a Flat/ })).toContainText('練到第 1 句');
  await page.getByRole('button', { name: '返回' }).click();
  await expect(page.getByRole('button', { name: /生活對話/ })).toContainText('1 / 6');
  await expect(page.getByRole('list', { name: '我的素材' })).toHaveCount(0);
});

test('分類一層一層進去，手機返回鍵退一層', async ({ page }) => {
  await shelf(page, '聽力');
  await page.getByRole('button', { name: /大學影片/ }).click();
  await page.getByRole('region', { name: '主題' }).getByRole('button', { name: /環境/ }).click();
  await page.getByRole('region', { name: '內容' }).getByRole('button', { name: /地球與天災/ }).click();
  await expect(page.getByRole('heading', { name: '大學影片　環境　地球與天災' })).toBeVisible();
  await expect(page.getByRole('list', { name: '大學影片' })).toContainText('An Ocean of Air');
  await page.goBack();
  await expect(page.getByRole('region', { name: '內容' })).toBeVisible();
  await page.goBack();
  await page.goBack();
  await expect(page.getByRole('region', { name: '題型' })).toBeVisible();
});

test('地圖題看圖選字母，流程圖照順序填', async ({ page }) => {
  await shelf(page, '聽力');
  await page.getByRole('button', { name: /生活獨白/ }).click();
  await page.getByRole('button', { name: /A Visit to Elmwood/ }).click();
  const room = page.getByRole('dialog', { name: '聽力' });
  await expect(room.getByRole('img', { name: 'Elmwood Country Park' })).toBeVisible();
  await room.getByRole('group', { name: /^第 3 題/ }).getByRole('radio', { name: 'A' }).check();
  await room.getByRole('group', { name: /^第 7 題/ }).getByRole('radio', { name: 'F' }).check();
  await room.getByRole('button', { name: '對答案' }).click();
  await expect(room.getByRole('status')).toHaveText('2 / 10 答對');
  await room.getByRole('button', { name: '關閉' }).click();
  await page.getByRole('button', { name: '返回' }).click();
  await page.getByRole('button', { name: /課業討論/ }).click();
  await page.getByRole('button', { name: /A Study of Food Waste/ }).click();
  // 先點一格再點字；填錯了點一下就放回去
  const bank = room.getByRole('group', { name: '選項' });
  await bank.getByRole('button', { name: 'permission' }).click();
  await bank.getByRole('button', { name: 'cooks' }).click();
  await expect(bank.getByRole('button', { name: 'cooks' })).toHaveCount(0);
  await room.getByRole('button', { name: '第 4 題：cooks' }).click();
  await bank.getByRole('button', { name: 'bins' }).click();
  await room.getByRole('button', { name: '對答案' }).click();
  await expect(room.getByRole('status')).toHaveText('2 / 10 答對');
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
  await page.getByRole('button', { name: /生活獨白/ }).click();
  const item = page.getByRole('list', { name: '聽力示範' }).getByRole('button', { name: /Welcome to the Transport Museum/ });
  await expect(item).toContainText('10 題');
  await item.click();
  const room = page.getByRole('dialog', { name: '聽力' });
  // 作答時看不到逐字稿
  await expect(room).not.toContainText('Good morning, everyone');
  await room.getByLabel('as a place to keep trams').check();
  await room.getByLabel('It is only for children.').check();
  await room.getByRole('group', { name: /^第 4 題/ }).getByRole('radio', { name: 'A café' }).check();
  await room.getByLabel('第 7 題', { exact: true }).fill('Film.');
  // Enter 跳下一格，不會交卷
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(room.getByLabel('第 9 題', { exact: true })).toBeFocused();
  await page.keyboard.type('front gate');
  await room.getByRole('button', { name: '關閉' }).click();
  await page.reload();
  await page.getByText('聽力', { exact: true }).click();
  await item.click();
  await expect(room.getByLabel('第 9 題', { exact: true })).toHaveValue('front gate');
  await room.getByRole('button', { name: '對答案' }).click();
  await expect(room.getByRole('status')).toHaveText('3 / 10 答對');
  await expect(room).toContainText('It leaves from the back gate');
  await room.getByRole('button', { name: '重聽第 9 題的答案' }).click();
  await expect.poll(() => room.locator('video').evaluate((audio: HTMLVideoElement) => audio.currentTime)).toBeGreaterThan(60);
  await room.getByRole('button', { name: '關閉' }).click();
  await expect(item).toContainText('答對 3 / 10');
});

test('選兩個的題目選滿就鎖住，題號列跳得過去', async ({ page }) => {
  await shelf(page, '聽力');
  await page.getByRole('button', { name: /課業討論/ }).click();
  await page.getByRole('button', { name: /Choosing a Course for Next Year/ }).click();
  const room = page.getByRole('dialog', { name: '聽力' });
  await room.getByRole('button', { name: '到第 6–7 題' }).click();
  await expect(room.getByRole('checkbox', { name: 'Business Ethics' })).toBeFocused();
  await room.getByRole('checkbox', { name: 'Business Ethics' }).check();
  await room.getByRole('checkbox', { name: 'Data Analysis' }).check();
  await expect(room.getByRole('checkbox', { name: 'Marketing' })).toBeDisabled();
  await room.getByRole('button', { name: '對答案' }).click();
  await expect(room.getByRole('status')).toHaveText('2 / 10 答對');
});

test('對完答案，看得到錄音裡的陷阱', async ({ page }) => {
  await shelf(page, '聽力');
  await page.getByRole('button', { name: /生活對話/ }).click();
  await page.getByRole('button', { name: /Booking a Room for a Reunion/ }).click();
  const room = page.getByRole('dialog', { name: '聽力' });
  await room.getByLabel('第 1 題', { exact: true }).fill('birthday');
  await room.getByLabel('第 2 題', { exact: true }).fill('marlowe');
  await room.getByRole('button', { name: '對答案' }).click();
  await expect(room.getByRole('status')).toHaveText('1 / 10 答對');
  await expect(room.locator('.keys li').first()).toContainText('reunion');
  await expect(room.locator('.keys li').first().locator('s')).toHaveText('birthday');
});
