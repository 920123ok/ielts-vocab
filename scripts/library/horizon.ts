import { blocksOf, day, parse, textOf } from './html.ts';
import type { Raw, Source } from './source.ts';

const FOOTER = /^(?:Research in this article was funded|The views of the interviewees|If you liked this article|This article was originally published|This story was originally)/i;

export function readHorizon(url: string, html: string | Uint8Array): Raw | null {
  const page = parse(html);
  const body = page.querySelector('.article--body');
  if (!body) return null;
  const lead = textOf(page.querySelector('.article--header'));
  // 文中放大的引言（.text-center）會把內文的話再說一次
  const blocks = blocksOf(body, 'blockquote,figure,.text-center').filter((block) => !FOOTER.test(block.text));
  return {
    title: textOf(page.querySelector('.article--title h1')),
    authors: textOf(page.querySelector('.article--author_name')),
    date: day(page.querySelector('.article--date time')?.getAttribute('datetime') ?? ''),
    url,
    blocks: lead ? [{ kind: 'text', text: lead }, ...blocks] : blocks,
    glossary: [],
  };
}

const SITE = 'https://projects.research-and-innovation.ec.europa.eu';
const TOPICS = ['environment', 'health', 'science-society', 'social-sciences', 'food', 'space', 'agriculture', 'energy', 'transport', 'frontier-research'];

export const horizon: Source = {
  /** 首頁有最新的，主題頁有稍早的。 */
  async list(get) {
    const paths = new Set<string>();
    for (const page of ['', ...TOPICS.map((topic) => `/topics/${topic}`)]) {
      const html = String(await get(`${SITE}/en/horizon-magazine${page}`));
      for (const [, path] of html.matchAll(/href="(?:https:\/\/projects\.research-and-innovation\.ec\.europa\.eu)?(\/en\/horizon-magazine\/[a-z0-9-]{20,})"/g)) paths.add(path!);
    }
    return [...paths].map((path) => ({ id: `horizon-${path.split('/').at(-1)}`, url: SITE + path }));
  },
  async read({ url }, get) {
    return readHorizon(url, await get(url));
  },
};
