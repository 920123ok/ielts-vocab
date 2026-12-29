import { blocksOf, day, jsonLd, parse, textOf } from './html.ts';
import type { Raw, Source } from './source.ts';

const FOOTER = /^(?:This (?:piece|article|story|news story|feature|opinion piece) (?:was|is|has been) (?:produced|supported|originally|first|part)|The original version of this)/i;
/** 開頭的發稿地：[LAHORE] A new survey… */
const DATELINE = /^\[[\p{Lu}\s.,/’'-]+(?:,\s*SciDev\.Net\s*)?\]\s*/u;

export function readSciDev(url: string, html: string | Uint8Array): Raw | null {
  const page = parse(html);
  const body = page.querySelector('.fl-module-fl-post-content .fl-module-content');
  if (!body) return null;
  const authors = [...page.querySelectorAll('h4')].map(textOf).find((text) => /^By:/.test(text));
  return {
    title: textOf(page.querySelector('h1')),
    authors: (authors ?? '').replace(/^By:\s*/, ''),
    date: day(String(jsonLd(page).find((entry) => 'datePublished' in entry)?.datePublished ?? '')),
    url,
    blocks: blocksOf(body, 'figure,blockquote.quote,.wp-caption,.scide-entity-placement,[class*="scide-mid-of-content"]')
      .filter((block) => !FOOTER.test(block.text))
      .map((block) => ({ ...block, text: block.text.replace(DATELINE, '') })),
    glossary: [],
  };
}

/** 新聞只收最近一年半的。 */
const FRESH = 550 * 86_400_000;

export const scidev: Source = {
  async list(get) {
    const maps = String(await get('https://www.scidev.net/global/sitemap_index.xml')).match(/https:[^<]+\/article-sitemap\d*\.xml/g) ?? [];
    const map = String(await get(maps.at(-1) ?? 'https://www.scidev.net/global/article-sitemap.xml'));
    return [...map.matchAll(/<loc>(https:[^<]+\/(?:news|features|explainer|enterprise)\/([a-z0-9-]+)\/)<\/loc>\s*<lastmod>([^<]+)/g)]
      .sort((a, b) => b[3]!.localeCompare(a[3]!))
      .map(([, url, slug]) => ({ id: `scidev-${slug}`, url: url! }));
  },
  async read({ url }, get) {
    const raw = readSciDev(url, await get(url));
    return raw && Date.now() - Date.parse(raw.date) > FRESH ? null : raw;
  },
};
