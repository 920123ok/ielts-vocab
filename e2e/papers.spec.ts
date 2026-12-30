import { fileURLToPath } from 'node:url';
import { expect, test, type Locator, type Page } from '@playwright/test';

const PDF = fileURLToPath(new URL('fixtures/paper.pdf', import.meta.url)); // 自己寫的三頁假題本，第三頁是解答

async function open(page: Page) {
  await page.goto('./#/read');
  await page.getByText('題本', { exact: true }).click();
  await page.getByLabel('匯入題本 PDF').setInputFiles(PDF);
  const room = page.getByRole('dialog', { name: '題本' });
  await expect(room.getByText('/ 3')).toBeVisible();
  return room;
}
/** 電腦的答案卡一直在右邊，手機要按才打開。 */
async function begin(room: Locator, section: RegExp, project: string) {
  if (project === 'phone') await room.getByRole('button', { name: '開始作答' }).click();
  await room.getByRole('button', { name: section }).click();
}
const box = (room: Locator, question: number) => room.getByLabel(`第 ${question} 題`, { exact: true });
/** 手機一次只有一題，先跳過去。 */
async function goTo(room: Locator, question: number, project: string) {
  if (project === 'phone') await room.getByRole('button', { name: /打開題號$/ }).click();
  await room.getByRole('button', { name: `到第 ${question} 題`, exact: true }).click();
  await expect(box(room, question)).toBeVisible();
}

test('匯入 PDF、作答、交卷、讀解答頁、自動對答案並換算級分', async ({ page }, { project }) => {
  page.on('dialog', (dialog) => void dialog.accept());
  const room = await open(page);
  // 真的畫出黑字
  await expect.poll(() => room.getByRole('img', { name: '第 1 頁' }).evaluate((canvas: HTMLCanvasElement) => canvas.width > 0 && canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data.some((value, index) => index % 4 === 0 && value < 100))).toBe(true);
  await begin(room, /^閱讀/, project.name);
  await expect(room.getByRole('timer')).toHaveText(/^(60:00|59:5\d)$/);
  await box(room, 1).fill('f');
  await box(room, 1).press('Enter');
  await expect(box(room, 2)).toBeFocused();
  await box(room, 2).fill('false');
  await goTo(room, 21, project.name);
  await box(room, 21).fill('D');
  await goTo(room, 22, project.name);
  await box(room, 22).fill('b');

  // 重新整理，答案和時間都在
  await page.reload();
  await page.getByRole('button', { name: /^paper/ }).click();
  await expect(box(room, 1)).toHaveValue('f');

  await room.getByRole('button', { name: '交卷' }).click();
  await room.getByRole('spinbutton', { name: '頁碼' }).fill('3');
  await room.getByRole('spinbutton', { name: '頁碼' }).press('Enter');
  await room.getByRole('button', { name: '讀第 3 頁的解答' }).click();
  await expect(room.getByRole('status')).toContainText('讀到 40 題的解答');
  await expect(room.getByText('閱讀　3 / 40，約 5 分以下')).toBeVisible();
  await room.getByRole('button', { name: '第 2 題錯，改判' }).click();
  await expect(room.getByText('閱讀　4 / 40，約 5 分以下')).toBeVisible();
  await room.getByRole('button', { name: '關閉' }).click();
  await expect(page.getByRole('button', { name: /^paper/ })).toContainText('4 / 40');
});

test('時間到自動交卷', async ({ page }, { project }) => {
  await page.clock.install({ time: new Date(2027, 0, 5, 9) });
  const room = await open(page);
  await begin(room, /^聽力（/, project.name);
  await expect(room.getByRole('timer')).toBeVisible();
  await page.clock.fastForward('33:00');
  await expect(room.getByRole('status')).toHaveText('聽力　還沒對答案');
  await expect(room.getByLabel('第 1 題', { exact: true })).not.toBeEditable();
});

test('不是 PDF 的檔案說清楚，題本可以刪除', async ({ page }) => {
  page.on('dialog', (dialog) => void dialog.accept());
  const room = await open(page);
  await room.getByRole('button', { name: '關閉' }).click();
  await page.getByLabel('匯入題本 PDF').setInputFiles({ name: 'a.pdf', mimeType: 'application/pdf', buffer: Buffer.from('hello') });
  await expect(page.getByRole('alert')).toContainText('不是 PDF');
  await page.getByRole('button', { name: '刪除 paper' }).click();
  await expect(page.getByRole('button', { name: /^paper/ })).toHaveCount(0);
});

test('連續很快填好幾題、馬上重新整理，一題都不會掉', async ({ page }, { project }) => {
  const room = await open(page);
  await begin(room, /^閱讀/, project.name);
  await box(room, 1).waitFor();
  if (project.name === 'phone') {
    await box(room, 1).focus();
    await page.keyboard.type('a\na\na\na\na');
    await page.reload();
  } else {
    // 同一瞬間填完，畫面來不及重畫
    await page.evaluate(() => {
      for (const input of [...document.querySelectorAll<HTMLInputElement>('.answers li input')].slice(0, 5)) {
        input.value = 'a';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      location.reload();
    });
  }
  await page.getByRole('button', { name: /^paper/ }).click();
  for (const question of [1, 2, 3, 4, 5]) {
    await goTo(room, question, project.name);
    await expect(box(room, question)).toHaveValue('a');
  }
});

test('閱讀：文章和題目各看各的頁；手機切換，電腦並排', async ({ page }, { project }) => {
  const room = await open(page);
  await begin(room, /^閱讀/, project.name);
  const [article, questions] = [room.getByRole('region', { name: '文章' }), room.getByRole('region', { name: '題目' })];
  if (project.name === 'phone') {
    await expect(questions).toBeHidden();
    await room.getByText('題目', { exact: true }).click();
    await expect(article).toBeHidden();
  } else await expect(article).toBeVisible();
  const number = questions.getByRole('spinbutton', { name: '頁碼' });
  await number.fill('2');
  await number.press('Enter');
  await expect(questions.getByRole('img', { name: '第 2 頁' })).toBeInViewport();
  if (project.name === 'phone') await room.getByText('文章', { exact: true }).click();
  await expect(article.getByRole('spinbutton', { name: '頁碼' })).toHaveValue('1');
});

test('標記題目、快填選項、螢光筆，重開都還在', async ({ page }, { project }) => {
  const room = await open(page);
  await begin(room, /^閱讀/, project.name);
  if (project.name === 'phone') {
    await room.getByRole('button', { name: 'NOT GIVEN' }).click();
    await expect(box(room, 1)).toHaveValue('NOT GIVEN');
  } else await box(room, 1).fill('NOT GIVEN');
  await room.getByRole('button', { name: '標記第 1 題' }).click();
  const article = room.getByRole('region', { name: '文章' });
  await article.getByRole('button', { name: '螢光筆' }).click();
  const { x, y } = (await article.boundingBox())!;
  await page.mouse.move(x + 60, y + 90);
  await page.mouse.down();
  await page.mouse.move(x + 200, y + 93, { steps: 5 });
  await page.mouse.up();
  await expect(article.locator('.sheet-page path')).toHaveCount(1);
  await page.reload();
  await page.getByRole('button', { name: /^paper/ }).click();
  await expect(article.locator('.sheet-page path')).toHaveCount(1);
  await expect(room.getByRole('button', { name: '標記第 1 題' })).toHaveAttribute('aria-pressed', 'true');
  // 再點一下就擦掉
  await article.getByRole('button', { name: '螢光筆' }).click();
  await page.mouse.click(x + 120, y + 90);
  await expect(article.locator('.sheet-page path')).toHaveCount(0);
});
