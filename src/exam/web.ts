import { QUESTIONS, type Section } from './answers';

/** 從考題網站帶進來的一份考題，只存在這台裝置。 */
export interface WebTest {
  section: Section;
  /** 每個 Part 的文章和題目，都是整理過的 HTML。聽力沒有文章。 */
  parts: { text: string; ask: string }[];
  audio?: string;
  key: string[];
}
/** 書籤送來的一頁：網址、標題、內容、解答頁。 */
export interface Grabbed {
  u: string;
  t: string;
  h: string;
  k: string;
}

const HEAD = '#take=';

/** 書籤的程式。裝好後很難請人更新，所以只負責打包，看懂內容的事留在 app 做。 */
export const grabber = (app: string): string => `javascript:${encodeURIComponent(`(async()=>{
const w=open(''),c=d=>{d=d.cloneNode(true);d.querySelectorAll('script,style,svg,noscript,link,iframe,header,footer,nav,[src^="data:"]').forEach(e=>e.remove());return d.innerHTML},s=document.querySelector('a[href$="/solution"]');
let k='',t='';
try{if(s)k=c(new DOMParser().parseFromString(await(await fetch(s.href)).text(),'text/html').body)}catch(e){}
for(const x of new Uint8Array(await new Response(new Blob([JSON.stringify({u:location.href,t:document.title,h:c(document.body),k})]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()))t+=String.fromCharCode(x);
(w||window).location.href=${JSON.stringify(app + HEAD)}+btoa(t).replace(/\\+/g,'-').replace(/\\//g,'_')
})();void 0`)}`;

export const isGrabbed = (hash: string): boolean => hash.startsWith(HEAD);

/** 送壞的回 null。 */
export async function unpack(hash: string): Promise<Grabbed | null> {
  try {
    const bytes = Uint8Array.from(atob(hash.slice(HEAD.length).replace(/-/g, '+').replace(/_/g, '/')), (one) => one.charCodeAt(0));
    const page = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json() as Record<string, unknown>;
    return (['u', 't', 'h', 'k'] as const).every((name) => typeof page[name] === 'string') && /^https?:/.test(page.u as string) ? page as unknown as Grabbed : null;
  } catch {
    return null;
  }
}

const escape = (text: string) => text.replace(/[&<>"]/g, (one) => `&#${one.charCodeAt(0)};`);
const KEEP = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'TABLE', 'CAPTION', 'THEAD', 'TBODY', 'TR', 'TD', 'TH', 'UL', 'OL', 'LI', 'B', 'STRONG', 'I', 'EM', 'U', 'SUP', 'SUB', 'DIV']);
const DROP = 'script, style, noscript, .listen-from-here, .test-panel__question-num, .test-panel__answer-option, button, template, object, embed';

/** 「21-22」這種一格管好幾題。 */
function numbers(field: Element): [first: number, last: number] | null {
  const [first, last = first] = (field.getAttribute('data-num') ?? '').split('-').map(Number);
  return first && last && first <= last && last <= QUESTIONS ? [first, last] : null;
}
const name = ([first, last]: [number, number]) => `aria-label="第 ${first === last ? first : `${first}–${last}`} 題" data-n="${first}" data-m="${last}"`;

/** 只留認得的標籤，屬性全部重寫：網頁帶來的東西不能在 app 裡執行。 */
function clean(node: Node, base: string): string {
  if (node.nodeType === 3) return escape(node.textContent ?? '');
  if (node.nodeType !== 1) return '';
  const el = node as Element;
  if (el.matches(DROP)) return '';
  const inside = () => [...el.childNodes].map((child) => clean(child, base)).join('');
  if (el.matches('.test-panel__answer-item')) {
    const field = el.querySelector('input');
    const at = field && numbers(field);
    if (!at) return inside();
    const type = field.type === 'checkbox' ? 'checkbox' : 'radio';
    const value = escape(field.value);
    return `<label class="web-pick"><input type="${type}" name="web-${at[0]}" data-n="${at[0]}" data-m="${at[1]}" value="${value}"><b>${value}</b><span>${inside()}</span></label>`;
  }
  if (el.tagName === 'SELECT') {
    const at = numbers(el);
    const options = [...(el as HTMLSelectElement).options].map(({ value }) => value).filter(Boolean);
    return at ? `<select ${name(at)}><option value=""></option>${options.map((one) => `<option>${escape(one)}</option>`).join('')}</select>` : '';
  }
  if (el.tagName === 'INPUT') {
    const at = numbers(el);
    return at && (el as HTMLInputElement).type === 'text' ? `<input type="text" ${name(at)} placeholder="${at[0]}" lang="en" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">` : '';
  }
  if (el.tagName === 'BR') return '<br>';
  if (el.tagName === 'IMG') {
    const src = URL.parse(el.getAttribute('src') ?? '', base);
    return src?.protocol === 'https:' ? `<img src="${escape(src.href)}" alt="${escape(el.getAttribute('alt') ?? '')}" referrerpolicy="no-referrer">` : '';
  }
  if (!KEEP.has(el.tagName)) return inside();
  const tag = el.tagName.toLowerCase();
  const span = ['colspan', 'rowspan'].map((one) => (/^\d+$/.test(el.getAttribute(one) ?? '') ? ` ${one}="${el.getAttribute(one)}"` : '')).join('');
  const html = inside();
  return html.trim() || tag === 'td' || tag === 'th' ? `<${tag}${span}>${html}</${tag}>` : '';
}

/** 解答頁：逗號隔開的是幾種寫法，選兩個以上的題目則是全部都要選。 */
function readKeys(doc: Document): string[] {
  const key = Array.from({ length: QUESTIONS }, () => '');
  for (const item of doc.querySelectorAll('.list-answer-item')) {
    const [first, last = first] = (item.querySelector('.number')?.textContent?.match(/\d+/g) ?? []).map(Number);
    const answer = item.querySelector('.sys-answer')?.textContent?.replace(/\s+/g, ' ').trim();
    if (!first || !last || last > QUESTIONS || !answer) continue;
    const letters = /^[A-Z](\s*,\s*[A-Z])+$/.test(answer);
    const text = letters && first === last ? answer.replace(/\s/g, '') : answer.split(/\s*,(?!\d{3}(?!\d))\s*/).join(' / ');
    for (let at = first; at <= last; at++) key[at - 1] ||= text;
  }
  return key;
}

/** 目前看得懂 ieltsonlinetests.com 的考題頁。其他網站回 null。 */
export function readTest({ u, t, h, k }: Grabbed): { url: string; title: string; test: WebTest } | null {
  const read = (html: string) => new DOMParser().parseFromString(html, 'text/html');
  const doc = read(h);
  const texts = [...doc.querySelectorAll('.test-contents')];
  const asks = [...doc.querySelectorAll('.test-panel')];
  if (!asks.some((ask) => ask.querySelector('[data-num]'))) return null;
  const { origin, pathname } = new URL(u);
  const sound = doc.querySelector('audio source[src], audio[src]')?.getAttribute('src');
  const audio = sound ? URL.parse(sound, u) : null;
  return {
    url: origin + pathname,
    title: t.split(' | ')[0]!.trim() || pathname,
    test: {
      section: texts.length ? 'reading' : 'listening',
      parts: asks.map((ask, at) => ({ text: texts[at] ? clean(texts[at], u) : '', ask: clean(ask, u) })),
      ...(audio?.protocol === 'https:' && { audio: audio.href }),
      key: readKeys(read(k)),
    },
  };
}

/** 勾選題改了一格之後，這幾題各存什麼。選滿了就不再收，回 null。 */
export function picked(chosen: readonly string[], [first, last]: readonly [number, number]): Record<number, string> | null {
  const slots = last - first + 1;
  if (slots === 1) return { [first - 1]: chosen.join(',') };
  return chosen.length > slots ? null : Object.fromEntries(Array.from({ length: slots }, (_, at) => [first - 1 + at, chosen[at] ?? '']));
}
