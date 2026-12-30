import { strToU8, zipSync } from 'fflate';
import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const PDF = fileURLToPath(new URL('fixtures/paper.pdf', import.meta.url));
const zip = (files: Record<string, string>) => Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)]))));
const DOCX = zip({
  '[Content_Types].xml': '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  '_rels/.rels': '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  'word/document.xml': '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>The lighthouse keeper</w:t></w:r></w:p><w:p><w:r><w:t>He lived alone for thirty years.</w:t></w:r></w:p></w:body></w:document>',
});
const PPTX = zip({ 'ppt/slides/slide10.xml': '<a:p xmlns:a="x"><a:r><a:t>Last slide.</a:t></a:r></a:p>', 'ppt/slides/slide2.xml': '<a:p xmlns:a="x"><a:r><a:t>First </a:t></a:r><a:r><a:t>slide.</a:t></a:r></a:p>' });

/** 用瀏覽器畫一張印著英文的照片。 */
async function photo(page: Page): Promise<Buffer> {
  const url = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 500;
    const paint = canvas.getContext('2d')!;
    paint.fillStyle = '#f4f1e8';
    paint.fillRect(0, 0, 1200, 500);
    paint.fillStyle = '#222';
    paint.font = '40px Georgia, serif';
    ['Some people think that museums', 'should be free for everyone.', 'Do you agree or disagree?'].forEach((line, index) => paint.fillText(line, 80, 120 + index * 64));
    return canvas.toDataURL('image/jpeg', 0.9);
  });
  return Buffer.from(url.split(',')[1]!, 'base64');
}
const choose = (page: Page) => page.getByLabel('匯入檔案或照片');
async function mine(page: Page) {
  await page.goto('./#/read');
  await page.getByText('我的書', { exact: true }).click();
}

for (const { name, buffer, says } of [
  { name: 'keeper.docx', buffer: DOCX, says: 'He lived alone for thirty years.' },
  { name: 'talk.pptx', buffer: PPTX, says: 'First slide.' },
  { name: 'page.html', buffer: Buffer.from('<nav>x</nav><h1>Tides</h1><p>The sea was calm.</p><script>document.title="hacked"</script>'), says: 'The sea was calm.' },
  { name: 'note.md', buffer: Buffer.from('# Tides\n\nThe **sea** was [calm](https://example.com).'), says: 'The sea was calm.' },
]) {
  test(`匯入 ${name} 就能讀`, async ({ page }) => {
    await mine(page);
    await choose(page).setInputFiles({ name, mimeType: 'application/octet-stream', buffer });
    await expect(page.getByRole('dialog').locator('article')).toContainText(says);
    await expect(page).not.toHaveTitle(/hacked/);
  });
}

test('匯入 PDF 就能讀，讀不了的檔案會說明', async ({ page }) => {
  await mine(page);
  await choose(page).setInputFiles({ name: 'old.doc', mimeType: 'application/msword', buffer: Buffer.from('x') });
  await expect(page.getByRole('alert')).toContainText('.docx');
  await choose(page).setInputFiles(PDF);
  await expect(page.getByRole('dialog').locator('article')).toContainText(/\w{4}/, { timeout: 20_000 });
});

test('拍一張照片，認出英文，改過再讀；題目也能用拍的', async ({ page }) => {
  test.setTimeout(90_000);
  await mine(page);
  const picture = { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: await photo(page) };
  await choose(page).setInputFiles(picture);
  const paste = page.getByRole('dialog', { name: '貼上文章' });
  await expect(paste.getByRole('textbox')).toHaveValue(/museums should be free for everyone/, { timeout: 60_000 });
  await paste.getByRole('button', { name: '開始讀' }).click();
  await expect(page.getByRole('dialog').locator('article')).toContainText('free for everyone');
  await page.getByRole('dialog', { name: '閱讀' }).getByRole('button', { name: '關閉' }).click();
  await page.getByText('寫作', { exact: true }).click();
  await page.getByRole('button', { name: '寫一篇' }).click();
  await page.getByLabel('拍題目或選檔案').setInputFiles(picture);
  await expect(page.getByLabel('貼上自己的題目')).toHaveValue(/Do you agree or disagree/, { timeout: 60_000 });
});

test('拍下來的題本變成一份可以作答的題本', async ({ page }) => {
  await page.goto('./#/read');
  await page.getByText('題本', { exact: true }).click();
  const picture = { name: 'a.jpg', mimeType: 'image/jpeg', buffer: await photo(page) };
  await page.getByLabel(/匯入題本/).setInputFiles([picture, { ...picture, name: 'b.jpg' }]);
  const room = page.getByRole('dialog', { name: '題本' });
  await expect(room.getByText('/ 2')).toBeVisible();
  // 真的畫出黑字
  await expect.poll(() => room.locator('canvas').first().evaluate((canvas: HTMLCanvasElement) => {
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    let dark = 0;
    for (let index = 0; index < data.length; index += 4) if (data[index]! < 90 && data[index + 3]! > 200) dark++;
    return dark;
  })).toBeGreaterThan(200);
});

test('認字中途亂跑、整個重開，回來會接著做，字也還在', async ({ page }) => {
  test.setTimeout(120_000);
  await mine(page);
  const picture = { name: 'a.jpg', mimeType: 'image/jpeg', buffer: await photo(page) };
  await choose(page).setInputFiles([picture, { ...picture, name: 'b.jpg' }, { ...picture, name: 'c.jpg' }]);
  const list = page.getByRole('list', { name: '匯入' });
  await expect(list).toContainText('3 個檔案');
  for (let press = 0; press < 10; press++) await page.keyboard.press('Enter');
  await page.goto('./#/cards');
  await page.goto('./#/stats');
  await page.reload();
  await page.goto('./#/read');
  await list.getByRole('button', { name: /看一下再讀/ }).click({ timeout: 90_000 });
  const paste = page.getByRole('dialog', { name: '貼上文章' });
  const text = await paste.getByRole('textbox').inputValue();
  expect(text.match(/free for everyone/g)).toHaveLength(3);
  // 改到一半關掉也留著
  await paste.getByRole('textbox').fill('My museum\n\nIt was free for everyone.');
  await page.reload();
  await list.getByRole('button', { name: /看一下再讀/ }).click();
  await expect(paste.getByRole('textbox')).toHaveValue(/^My museum/);
  // 連點只存一次
  await paste.getByRole('button', { name: '開始讀' }).dblclick();
  await page.getByRole('dialog', { name: '閱讀' }).getByRole('button', { name: '關閉' }).click();
  await expect(page.getByText('My museum', { exact: true })).toHaveCount(1);
  await expect(list).toHaveCount(0);
});

test('取消匯入就停下來，不會再冒出來', async ({ page }) => {
  await mine(page);
  const picture = { name: 'a.jpg', mimeType: 'image/jpeg', buffer: await photo(page) };
  await choose(page).setInputFiles([picture, picture]);
  const list = page.getByRole('list', { name: '匯入' });
  await list.getByRole('button', { name: /^移除/ }).click();
  await expect(list).toHaveCount(0);
  await page.reload();
  await page.waitForTimeout(1500);
  await expect(list).toHaveCount(0);
});
