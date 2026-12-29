import { align } from './align.ts';
import { blocksOf, parse, textOf } from './html.ts';
import type { Raw, Source } from './source.ts';
import { toTaiwan } from './text.ts';

const SKIP = 'figure,.twitter-tweet,.wp-caption,.factbox,.tagline,.originally-published,.gv-embed,.contributors,.post-sharing-icons';

/** 從合作媒體轉載的文章，授權條件要看原媒體。 */
const REPUBLISHED = /republish|originally (?:published|appeared)|first published|content[- ](?:sharing|partnership)/i;

/** 譯文頁列出的英文原文；沒有就是原創的中文文章。 */
export function originalOf(html: string | Uint8Array): string | null {
  const link = parse(html).querySelector('.post-translations a[href^="https://globalvoices.org/2"]');
  return link?.getAttribute('href') ?? null;
}

function people(page: Document, label: RegExp): string[] {
  const names = [...page.querySelectorAll('.contributor-name')]
    .filter((entry) => label.test(textOf(entry.querySelector('.credit-label'))))
    .map((entry) => textOf(entry.querySelector('a') ?? entry));
  return [...new Set(names)];
}

const titleOf = (page: Document) => textOf(page.querySelector('.post-title'));

export function readGlobalVoices(url: string, html: string | Uint8Array, zhHtml?: string | Uint8Array): Raw | null {
  const page = parse(html);
  const entry = page.querySelector('.entry');
  if (!entry) return null;
  const raw: Raw = {
    title: titleOf(page),
    authors: people(page, /./).join(', '),
    date: /globalvoices\.org\/(\d{4})\/(\d\d)\/(\d\d)\//.exec(url)?.slice(1).join('-') ?? '',
    url,
    blocks: blocksOf(entry, SKIP),
    glossary: [],
  };
  if (raw.blocks.some((block) => REPUBLISHED.test(block.text))) return null;
  const zhPage = zhHtml && parse(zhHtml);
  const zhEntry = zhPage && zhPage.querySelector('.entry');
  if (!zhPage || !zhEntry) return raw;
  const isChinese = (text: string) => (text.match(/\p{Script=Han}/gu)?.length ?? 0) > text.length * 0.3;
  const blocks = align(raw.blocks, blocksOf(zhEntry, SKIP).filter((block) => isChinese(block.text)).map((block) => ({ ...block, text: toTaiwan(block.text) })));
  if (!blocks) return raw;
  const translators = people(zhPage, /譯者/);
  return { ...raw, titleZh: titleOf(zhPage), authors: translators.length > 0 ? `${raw.authors}，中譯：${translators.join('、')}` : raw.authors, blocks };
}

export const gv: Source = {
  /** 志工翻成繁體中文的優先，再來是英文版最新的。 */
  async list(get) {
    const zh = JSON.parse(String(await get('https://zht.globalvoices.org/wp-json/wp/v2/posts?per_page=40&_fields=id,link'))) as { id: number; link: string }[];
    const feed = String(await get('https://globalvoices.org/feed/'));
    const latest = [...feed.matchAll(/<item>[\s\S]*?<link>([^<]+)<\/link>[\s\S]*?\?p=(\d+)</g)];
    return [...zh.map(({ id, link }) => ({ id: `gv-zh${id}`, url: link, zh: link })), ...latest.map(([, url, id]) => ({ id: `gv-${id}`, url: url! }))];
  },
  async read({ url, zh }, get) {
    if (!zh) return readGlobalVoices(url, await get(url));
    const translation = await get(zh);
    const original = originalOf(translation);
    return original ? readGlobalVoices(original, await get(original), translation) : null;
  },
};
