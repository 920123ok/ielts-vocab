/**
 * Google 登入。用官方的瀏覽器流程，不載入 Google 的程式。
 * 只要「這個 app 自己的資料夾」權限，看不到硬碟裡其他檔案。
 * https://developers.google.com/identity/protocols/oauth2/javascript-implicit-flow
 */
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
/** Google 發的識別碼，可以公開；只能登入申請它的那個帳號。空的時候同步的畫面不會出現。 */
const CLIENT = '57616284157-d1v98epd6c7rn6ls2ge8gh4m2gml1788.apps.googleusercontent.com';

const read = (key: string) => {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
};
export const clientId = () => read('google-client') || CLIENT;

const STATE = 'google-state';
const TOKEN = 'google-token';
const home = () => new URL(import.meta.env.BASE_URL, location.origin).href;

function address(state: string, more: Record<string, string>): string {
  return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: clientId(), redirect_uri: home(), response_type: 'token', scope: SCOPE, state, ...more })}`;
}

/** 整頁到 Google 登入，完成後回到 app。 */
export function signIn(hint: string): void {
  const state = crypto.randomUUID();
  localStorage.setItem(STATE, state);
  location.assign(address(state, hint ? { login_hint: hint } : {}));
}

/** 從 Google 回來的網址。代號對不上的不收。 */
function accept(hash: string, state: string): boolean {
  const back = new URLSearchParams(hash.replace(/^#/, ''));
  const token = back.get('access_token');
  if (!state || back.get('state') !== state || !token || !back.get('scope')?.split(' ').includes(SCOPE)) return false;
  localStorage.setItem(TOKEN, JSON.stringify({ token, until: Date.now() + (Number(back.get('expires_in')) || 0) * 1000 - 60_000 }));
  return true;
}

export type Back = 'frame' | 'in' | 'refused' | null;
/** 開啟時跑一次。frame：這一頁開在續登入用的小框裡，不用畫面。 */
export function receiveSignIn(): Back {
  const back = new URLSearchParams(location.hash.replace(/^#/, ''));
  if (!back.has('state') || !(back.has('access_token') || back.has('error'))) return null;
  if (window.parent !== window) {
    window.parent.postMessage({ google: location.hash }, location.origin);
    return 'frame';
  }
  const good = accept(location.hash, read(STATE));
  localStorage.removeItem(STATE);
  history.replaceState(null, '', `${location.pathname}#/settings`);
  return good ? 'in' : 'refused';
}

/** 登入一小時就過期。還在 Google 登入狀態時，用看不見的小框換一張新的。 */
function renew(hint: string): Promise<boolean> {
  return new Promise((resolve) => {
    const state = crypto.randomUUID();
    const frame = document.createElement('iframe');
    frame.hidden = true;
    frame.src = address(state, { prompt: 'none', ...(hint && { login_hint: hint }) });
    const end = (good: boolean) => {
      clearTimeout(timer);
      window.removeEventListener('message', listen);
      frame.remove();
      resolve(good);
    };
    const listen = ({ source, origin, data }: MessageEvent<{ google?: unknown }>) => {
      if (source === frame.contentWindow && origin === location.origin && typeof data?.google === 'string') end(accept(data.google, state));
    };
    const timer = setTimeout(() => end(false), 10_000);
    window.addEventListener('message', listen);
    document.body.append(frame);
  });
}

const saved = (): string | null => {
  try {
    const { token, until } = JSON.parse(read(TOKEN)) as { token: string; until: number };
    return until > Date.now() ? token : null;
  } catch {
    return null;
  }
};
/** 拿不到就要請使用者再登入一次。 */
export async function getToken(hint: string): Promise<string | null> {
  return saved() ?? ((await renew(hint)) ? saved() : null);
}
export const dropToken = () => localStorage.removeItem(TOKEN);
