import { day, parse, textOf } from './html.ts';
import type { Raw, Source } from './source.ts';

/** eLife API 給的摘要。內文是帶標籤的字串。 */
export interface Digest {
  id: string;
  title: string;
  published: string;
  subjects?: { name: string }[];
  content: { type: string; text?: string }[];
}

const plain = (html: string) => textOf(parse(`<p>${html}</p>`).querySelector('p'));

export function readElife(digest: Digest): Raw | null {
  // eLife 沒有公布 AI 規定，只收 ChatGPT 流行之前寫的
  if (digest.published >= '2023') return null;
  return {
    title: plain(digest.title),
    authors: 'eLife',
    date: day(digest.published),
    url: `https://elifesciences.org/digests/${digest.id}`,
    hint: digest.subjects?.map((subject) => subject.name).join(', ') ?? '',
    blocks: digest.content.flatMap(({ type, text }) => (type === 'paragraph' && text ? [{ kind: 'text' as const, text: plain(text) }] : [])),
    glossary: [],
  };
}

const API = 'https://api.elifesciences.org/digests';
/** 2022 年底以前大約有這麼多頁，每頁 100 篇。 */
const PAGES = 12;

export const elife: Source = {
  /** 舊摘要不會再變，每天翻不同的一頁就好。 */
  async list(get) {
    const page = 1 + (Math.floor(Date.now() / 86_400_000) % PAGES);
    const { items } = JSON.parse(String(await get(`${API}?per-page=100&page=${page}&order=asc`))) as { items: Digest[] };
    return items.filter(({ published }) => published < '2023').map(({ id }) => ({ id: `elife-${id}`, url: `${API}/${id}` }));
  },
  async read({ url }, get) {
    return readElife(JSON.parse(String(await get(url))) as Digest);
  },
};
