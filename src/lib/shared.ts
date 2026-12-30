import { setPrefs } from './prefs';

let waiting: string | null = null;

/** 從手機的「分享」帶進來的網址。有些 app 把網址放在文字裡。 */
export function sharedLink(search: string): string | null {
  const query = new URLSearchParams(search);
  return /https?:\/\/\S+/.exec(`${query.get('link') ?? ''} ${query.get('text') ?? ''} ${query.get('title') ?? ''}`)?.[0] ?? null;
}

/** 開啟時跑一次：帶到聽力，並把網址列清乾淨，重新整理才不會再加一次。 */
export function receiveShared(): void {
  waiting = sharedLink(location.search);
  if (!waiting) return;
  setPrefs({ shelf: 'videos' });
  history.replaceState(null, '', `${location.pathname}#/read`);
}

export function takeShared(): string | null {
  const link = waiting;
  waiting = null;
  return link;
}
