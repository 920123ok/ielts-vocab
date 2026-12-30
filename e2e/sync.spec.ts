import { devices, expect, test, type BrowserContext, type Page } from '@playwright/test';

// Chrome 不讓外部網站的框連回本機；正式網站是 https，不受這個限制
test.use({ launchOptions: { args: ['--disable-features=LocalNetworkAccessChecks'] } });

/** 假的 Google：登入頁直接帶著權限回來，硬碟放在記憶體裡。 */
class Google {
  files = new Map<string, { name: string; body: Buffer }>();
  asked: string[] = [];
  signedIn = true;
  apiOpen = true;
  async serve(context: BrowserContext) {
    await context.route('https://accounts.google.com/**', async (route) => {
      const query = new URL(route.request().url()).searchParams;
      this.asked.push(query.get('prompt') ?? 'page');
      const silent = query.get('prompt') === 'none';
      const back = new URLSearchParams({ state: query.get('state')!, ...(silent && !this.signedIn ? { error: 'interaction_required' } : { access_token: 'tok', expires_in: '3600', scope: query.get('scope')! }) });
      await route.fulfill({ contentType: 'text/html', body: `<script>location.replace(${JSON.stringify(`${query.get('redirect_uri')}#${back}`)})</script>` });
    });
    await context.route('https://www.googleapis.com/**', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      const json = (data: unknown, status = 200) => route.fulfill({ status, headers, json: data });
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      expect(request.headers().authorization).toBe('Bearer tok');
      if (!this.apiOpen) return json({ error: { errors: [{ reason: 'accessNotConfigured' }] } }, 403);
      if (url.pathname.endsWith('/about')) return json({ user: { emailAddress: 'someone@example.com' } });
      const id = url.pathname.split('/files/')[1];
      if (request.method() === 'POST') {
        const made = `f${this.files.size}`;
        this.files.set(made, { name: request.postDataJSON().name, body: Buffer.alloc(0) });
        return json({ id: made });
      }
      if (request.method() === 'PATCH') {
        this.files.get(id!)!.body = request.postDataBuffer()!;
        return json({ id });
      }
      if (id) return route.fulfill({ headers, contentType: 'application/gzip', body: this.files.get(id)!.body });
      return json({ files: [...this.files].map(([id, { name, body }]) => ({ id, name, md5Checksum: body.toString('base64').slice(-40) + body.length })) });
    });
  }
}
async function open(context: BrowserContext, google: Google): Promise<Page> {
  await google.serve(context);
  await context.addInitScript(() => localStorage.setItem('google-client', 'test'));
  const page = await context.newPage();
  await page.goto('./#/settings');
  return page;
}
const section = (page: Page) => page.getByRole('region', { name: '同步' });
const turnOn = async (page: Page) => {
  await section(page).getByRole('switch').click();
  await expect(section(page).getByRole('status')).toContainText('上次同步');
};

test('手機背的單字，電腦登入就看得到；之後自動同步', async ({ browser, baseURL }) => {
  const google = new Google();
  const phone = await open(await browser.newContext({ ...devices['Pixel 7'], baseURL: baseURL! }), google);
  await phone.goto('./#/today');
  await phone.getByRole('button', { name: /^開始/ }).click();
  await phone.keyboard.press('Enter');
  await phone.waitForTimeout(300);
  await phone.keyboard.press('3');
  await expect.poll(() => phone.evaluate(() => new Promise((resolve) => { const open = indexedDB.open('ielts-vocab'); open.onsuccess = () => { const all = open.result.transaction('logs').objectStore('logs').count(); all.onsuccess = () => { open.result.close(); resolve(all.result); }; }; }))).toBe(1);
  await phone.goto('./#/settings');
  await phone.reload();
  await turnOn(phone);
  expect([...google.files.values()].map(({ name }) => name)).toEqual([expect.stringMatching(/^records-/)]);

  const mac = await open(await browser.newContext({ ...devices['Desktop Chrome'], baseURL: baseURL! }), google);
  await turnOn(mac);
  expect(google.files.size).toBe(2);
  await mac.goto('./#/stats');
  await expect(mac.locator('.stats')).toContainText('1');
  const count = (page: Page) => page.evaluate(() => new Promise((resolve) => { const open = indexedDB.open('ielts-vocab'); open.onsuccess = () => { const all = open.result.transaction('progress').objectStore('progress').count(); all.onsuccess = () => { open.result.close(); resolve(all.result); }; }; }));
  expect(await count(mac)).toBe(1);
});

test('登入過期會自己續，續不了才請人登入', async ({ context }) => {
  const google = new Google();
  const page = await open(context, google);
  await turnOn(page);
  await page.evaluate(() => localStorage.removeItem('google-token'));
  await section(page).getByRole('button', { name: '立即同步' }).click();
  await expect.poll(() => google.asked).toEqual(['page', 'none']);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('google-token'))).toContain('tok');
  await expect(section(page).getByRole('button', { name: '立即同步' })).toBeEnabled();

  google.signedIn = false;
  await page.evaluate(() => localStorage.removeItem('google-token'));
  await section(page).getByRole('button', { name: '立即同步' }).click();
  await expect(section(page).getByRole('alert')).toContainText('登入過期');
  await page.getByRole('link', { name: '今日' }).click();
  await page.getByRole('button', { name: '登入 Google 繼續同步' }).click();
  await expect(section(page).getByRole('status')).toContainText('上次同步');
});

test('硬碟權限沒打開時說清楚；關掉就不再連 Google', async ({ context }) => {
  const google = new Google();
  google.apiOpen = false;
  const page = await open(context, google);
  await section(page).getByRole('switch').click();
  await expect(section(page).getByRole('alert')).toContainText('權限還沒打開');
  await section(page).getByRole('switch').click();
  await expect(section(page).getByRole('button')).toHaveCount(0);
  const before = google.asked.length;
  await page.reload();
  await expect(section(page).getByRole('switch')).not.toBeChecked();
  expect(google.asked.length).toBe(before);
});

test('別人給的登入網址不收', async ({ page }) => {
  await page.goto('./#state=evil&access_token=stolen&expires_in=3600&scope=https://www.googleapis.com/auth/drive.appdata');
  await expect(page.getByRole('heading', { name: '備份' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('google-token'))).toBeNull();
  expect(page.url()).not.toContain('stolen');
  await expect(section(page).getByRole('switch')).not.toBeChecked();
  await expect(section(page).getByRole('alert')).toContainText('沒有登入成功');
});
