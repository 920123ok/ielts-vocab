import { JSDOM } from 'jsdom';
import type { Block } from '../../src/read/epub.ts';
import { tidy } from './text.ts';

const utf8 = new TextDecoder();

/** 有些頁面沒寫編碼，jsdom 會當成 Latin-1，所以先自己照 UTF-8 解開。 */
export const parse = (html: string | Uint8Array): Document => new JSDOM(typeof html === 'string' ? html : utf8.decode(html)).window.document;

export const textOf = (element: Element | null | undefined): string => tidy(element?.textContent ?? '');

/** 依序讀出標題和段落；skip 選到的整塊不要。 */
export function blocksOf(root: Element, skip = 'figure'): Block[] {
  const copy = root.cloneNode(true) as Element;
  for (const element of copy.querySelectorAll(`script,style,noscript,iframe,audio,video,table,${skip}`)) element.remove();
  for (const sup of copy.querySelectorAll('sup')) if (sup.querySelector('a') || sup.closest('a')) sup.remove();
  for (const br of copy.querySelectorAll('br')) br.replaceWith(' ');
  const blocks: Block[] = [];
  for (const element of copy.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li')) {
    if (element.querySelector('p,li')) continue; // 只取最裡面那一層
    const text = textOf(element);
    if (!text) continue;
    // 有些網站的小標題用整段粗體，沒有用標題標籤
    const bold = text.length <= 80 && !/[.!?…:,]["”’]?$/.test(text) && textOf(element.querySelector('strong,b')) === text;
    blocks.push({ kind: bold || element.localName.startsWith('h') ? 'heading' : 'text', text });
  }
  return blocks;
}

/** 頁面裡的 JSON-LD；格式壞掉的略過。 */
export function jsonLd(page: Document): Record<string, unknown>[] {
  return [...page.querySelectorAll('script[type="application/ld+json"]')].flatMap((script) => {
    try {
      return [JSON.parse(script.textContent ?? '') as Record<string, unknown>];
    } catch {
      return [];
    }
  });
}

/** 任何看得懂的日期變成 2026-12-23；看不懂回傳空字串。 */
export function day(value: string): string {
  if (/^\d{4}-\d\d-\d\d/.test(value)) return value.slice(0, 10);
  const date = new Date(`${value} UTC`);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}
