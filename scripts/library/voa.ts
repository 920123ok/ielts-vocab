import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import type { Term } from '../../src/library/types.ts';
import { blocksOf, day, jsonLd, parse, textOf } from './html.ts';
import { interleave, type Raw, type Source } from './source.ts';

/** VOA 自己的稿子屬於公有領域；改寫自通訊社或其他媒體的不是。 */
const WIRE = /Associated Press|\bAP\b|Reuters|Agence France|\bAFP\b|Bloomberg|Hechinger|based on (?:a |an |the )?(?:story|stories|report|reports|reporting|article)\b/;
/** 節目常在文末放歌，文中也引歌詞。 */
const SONG = /\b(?:songs?|lyrics?|sing(?:s|ing|ers?)?|sang|musicals?)\b/i;
/** 對聽眾說的話，讀文章時用不到。 */
const CHATTER = /comments section|learningenglish@|until next time|^and that[’'‘]s |join us again|^thank you, and I[’'‘]m |brings us to the end of|^I[’'‘]m [^,.]+(?:, Jr)?\.$/i;
const CREDIT = /^(?:Dr\. )?(.+?) (?:wrote|reported|produced|created|prepared|adapted) (?:this|the) (?:story|lesson|report|article|program)\b.*?(?:Learning English|VOA)/;
const SIGN_OFF = /^(?:And )?I[’'‘]m [A-Z][^,!?]{2,40}[.!]?$/;
const END = /^_{5,}|^Words in This Story|^(?:Now it[’']s your turn|We want to hear from you|What do you think|Write to us)/i;

const decode = (value: unknown): string => {
  const text = parse(`<p>${typeof value === 'string' ? value : ''}</p>`);
  return textOf(text.querySelector('p'));
};

function glossaryOf(body: Element): Term[] {
  const heading = [...body.querySelectorAll('h2,h3,h4,p')].find((element) => /^Words in (?:This|the) (?:Story|Lesson|Article)/i.test(textOf(element)));
  if (!heading) return [];
  const terms: Term[] = [];
  for (let next = heading.nextElementSibling; next; next = next.nextElementSibling) {
    const strong = next.querySelector('strong');
    if (next.localName !== 'p' || !strong) continue;
    const term = textOf(strong).replace(/[\s–—:-]+$/, '');
    const match = /^[\s–—:-]*((?:phrasal )?(?:n|v|adj|adv|prep|conj|pron|phrase|idiom|expression|abbr|interj|exp)[a-z ]*\.?)\s*(.+)$/i.exec(textOf(next).slice(textOf(strong).length));
    if (term && term.length < 40 && match) terms.push({ term, en: `${match[1]!.replace(/\.?$/, '.')} ${match[2]}` });
  }
  return terms;
}

export function readVoa(url: string, html: string | Uint8Array): Raw | null {
  const page = parse(html);
  const body = page.querySelector('#article-content .wsw');
  const meta = jsonLd(page).find((entry) => 'datePublished' in entry);
  if (!body || !meta) return null;
  const all = blocksOf(body, '.wsw__embed,figure');
  const texts = all.map((block) => block.text);
  if (texts.some((text) => WIRE.test(text) || SONG.test(text))) return null;
  const credit = texts.map((text) => CREDIT.exec(text)?.[1]).find(Boolean);
  if (!credit) return null;
  const end = all.findIndex(({ text }, index) => index > 2 && (SIGN_OFF.test(text) || END.test(text) || CREDIT.test(text)));
  return {
    title: textOf(page.querySelector('h1')) || decode(meta.headline),
    authors: credit,
    date: day(String(meta.datePublished)),
    url,
    hint: decode(meta.articleSection),
    blocks: (end < 0 ? all : all.slice(0, end)).filter((block) => !CHATTER.test(block.text)),
    glossary: glossaryOf(body),
  };
}

/** 固定欄目：教英文、介紹片語和美國歷史，內容不會過時。 */
const SERIES = /words-and-their-stories|everyday-grammar|ask-a-teacher|education-tip|american-stories|national-park|presidents|how-to|^why-|^what-/;
const NOT_ARTICLE = /quiz|newscast|podcast|day-in-photos|lets-learn|news-words|english-in-a-minute|test-your|lesson-\d|video|wav$|mp3$/;
/** 時事報導放久了就過期。 */
const NEWS = /As It Is|Trending/;

const hash = (text: string) => createHash('sha1').update(text).digest('hex');

export const voa: Source = {
  /** VOA 在 2025 年 3 月停更，舊文章用固定的亂數順序收，各種主題才會平均。 */
  async list(get) {
    const urls = [];
    for (const part of [1, 2]) {
      const file = await get(`https://learningenglish.voanews.com/sitemap_428_${part}.xml.gz`);
      const map = String(file[0] === 0x1f ? gunzipSync(file) : file);
      urls.push(...[...map.matchAll(/<loc>([^<]+\/a\/([a-z0-9-]*[a-z]{3}[a-z0-9-]*)\/(\d+)\.html)<\/loc>/g)].map(([, url, slug, id]) => ({ url: url!, slug: slug!, id: `voa-${id}` })));
    }
    const mixed = urls
      .filter(({ slug }) => !NOT_ARTICLE.test(slug))
      .map((item) => ({ ...item, order: hash(item.url) }))
      .sort((a, b) => a.order.localeCompare(b.order));
    const isSeries = ({ slug }: { slug: string }) => SERIES.test(slug);
    return interleave(mixed.filter(isSeries), mixed.filter((item) => !isSeries(item))).map(({ id, url }) => ({ id, url }));
  },
  async read({ url }, get) {
    const raw = readVoa(url, await get(url));
    return raw && NEWS.test(raw.hint ?? '') ? null : raw;
  },
};
