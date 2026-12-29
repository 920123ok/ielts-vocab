import type { Term } from '../../src/library/types.ts';
import { align } from './align.ts';
import { blocksOf, day, parse, textOf } from './html.ts';
import { interleave, type Raw, type Source } from './source.ts';
import { toTaiwan } from './text.ts';

/** 內文後面接的都是致謝、聲明和參考文獻。 */
const TAIL = /^(glossary|conflicts? of interest|acknowledge?ments?|author contributions?|ai tool statement|original source article|references|funding|further resources|术语表|利益冲突|致谢|作者贡献|ai ?人工智能工具|原文$|原始文章|参考文献|资金)/i;
/** 這幾節會交代有沒有用 AI；參考文獻裡出現 AI 不算。 */
const STATEMENTS = /^(acknowledge?ments?|author contributions?|ai tool statement|致谢|作者贡献|ai ?人工智能工具)/i;
const AI = /\bgenerative|\bgen ai|chatgpt|gpt-?\d|deepseek|gemini|copilot|claude|language model|人工智能工具|大语言模型/i;
/** Frontiers 替每張圖產生的替代文字與內文無關。 */
const HARMLESS = /\bnot used\b|\bno gen(erative)? ai\b|alt text|未使用/i;

function sections(page: Document) {
  const children = [...page.querySelector('.fulltext-content')!.children];
  const isHeading = (element: Element) => /^h[1-6]$/.test(element.localName);
  const end = children.findIndex((element) => isHeading(element) && TAIL.test(textOf(element)));
  const body = page.createElement('div');
  body.append(...(end < 0 ? children : children.slice(0, end)).map((element) => element.cloneNode(true)));
  const tail = page.createElement('div');
  tail.append(...(end < 0 ? [] : children.slice(end)).map((element) => element.cloneNode(true)));
  let inside = false;
  let usesAi = false;
  for (const { kind, text } of blocksOf(tail)) {
    if (kind === 'heading') inside = STATEMENTS.test(text);
    else if (inside && text.split(/(?<=[.。])\s*/).some((sentence) => AI.test(sentence) && !HARMLESS.test(sentence))) usesAi = true;
  }
  return { body, usesAi };
}

/** 字彙表的一條：<strong>Term</strong>: ↑ definition，以 KC1 這種編號對應中文版。 */
function glossaryOf(page: Document): Map<string, { term: string; text: string }> {
  return new Map(
    [...page.querySelectorAll('.fulltext-content p[id^="KC"]')].map((entry) => {
      const copy = entry.cloneNode(true) as Element;
      const name = copy.querySelector('strong');
      const term = textOf(name);
      name?.remove();
      for (const link of copy.querySelectorAll('a[href^="#KC"]')) link.remove();
      return [entry.id, { term, text: textOf(copy).replace(/^[:：↑\s]+/, '') }];
    }),
  );
}

const titleOf = (page: Document) => textOf(page.querySelector('.fulltext-heading'));

export function readFym(url: string, html: string | Uint8Array, zhHtml?: string | Uint8Array): Raw | null {
  const page = parse(html);
  const { body, usesAi } = sections(page);
  if (usesAi) return null;
  const people = [...page.querySelectorAll('.fulltext-metadata')].find((group) => textOf(group.querySelector('.fulltext-metadata-heading')) === 'Authors');
  const raw: Raw = {
    title: titleOf(page),
    authors: [...(people?.querySelectorAll('.fulltext-person-name') ?? [])].map(textOf).join(', '),
    date: day(textOf(page.querySelector('.fulltext-date')).replace(/^Published:\s*/i, '')),
    url,
    blocks: blocksOf(body),
    glossary: [...glossaryOf(page).values()].map(({ term, text }): Term => ({ term, en: text })),
  };
  if (!zhHtml) return raw;

  const zhPage = parse(zhHtml);
  const zh = sections(zhPage);
  // 中文版自己的聲明會寫是不是機器翻的
  if (zh.usesAi) return raw;
  const blocks = align(raw.blocks, blocksOf(zh.body).map((block) => ({ ...block, text: toTaiwan(block.text) })));
  if (!blocks) return raw;
  const zhTerms = glossaryOf(zhPage);
  const glossary = [...glossaryOf(page)].map(([id, { term, text }]): Term => {
    const match = zhTerms.get(id);
    // 「珊瑚 (Coral)」後面的英文和 term 重複
    return match ? { term, en: text, zh: toTaiwan(`${match.term.replace(/\s*[(（][^()（）]*[)）]\s*$/, '')}：${match.text}`) } : { term, en: text };
  });
  return { ...raw, titleZh: toTaiwan(titleOf(zhPage)), blocks, glossary };
}

export const fym: Source = {
  /** 站點地圖列出每篇的中文版網址；有中文的和最新的輪流收。 */
  async list(get) {
    const map = String(await get('https://kids.frontiersin.org/sitemap.xml'));
    const all = map.split('<url>').flatMap((entry) => {
      const [, url, year, number] = /<loc>(https:\/\/kids\.frontiersin\.org\/articles\/10\.3389\/frym\.(\d{4})\.(\d+))<\/loc>/.exec(entry) ?? [];
      const zh = /hreflang="zh" href="([^"]+)"/.exec(entry)?.[1];
      return url ? [{ id: `fym-${year}-${number}`, url, year: year!, changed: /<lastmod>([^<]+)/.exec(entry)?.[1] ?? '', ...(zh ? { zh } : {}) }] : [];
    });
    all.sort((a, b) => b.changed.localeCompare(a.changed));
    const latest = String(Math.max(...all.map(({ year }) => Number(year))));
    return interleave(all.filter(({ zh }) => zh), all.filter(({ zh, year }) => !zh && year === latest)).map(({ id, url, zh }) => ({ id, url, ...(zh ? { zh } : {}) }));
  },
  async read({ url, zh }, get) {
    return readFym(url, await get(url), zh && (await get(zh)));
  },
};
