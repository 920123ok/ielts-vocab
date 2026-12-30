import type { Db } from '../db/db';
import { guessTopic } from '../library/topics';
import type { LibraryArticle } from '../library/types';
import type { Annotation } from './annotate';
import type { Book, Chapter } from './epub';

export interface Place {
  chapter: number;
  block: number;
}

/** 書架上的一本書或一篇文章。內文另外按章節存，列書架時不必全部讀出來。 */
export interface TextInfo {
  id: string;
  title: string;
  author: string;
  addedAt: Date;
  chapterTitles: string[];
  place: Place;
  /** 使用者同意把這本的內文傳給 Gemini。 */
  consent: boolean;
  finished?: Date;
  /** 自己匯入的才有：自動判斷或自己選的主題，空字串是判斷不出來。 */
  topic?: string;
  /** 文章庫的文章才有：出處和作者寫的難字解釋。 */
  article?: Pick<LibraryArticle, 'source' | 'titleZh' | 'date' | 'url' | 'glossary'> & { topic?: string };
}

const chapterRange = (id: string) => IDBKeyRange.bound([id], [id, []]);

export async function addText(db: Db, book: Book, now: Date, id: string = crypto.randomUUID(), more: Partial<TextInfo> = {}): Promise<string> {
  const tx = db.transaction(['texts', 'chapters'], 'readwrite');
  void tx.objectStore('texts').put({
    id,
    title: book.title,
    author: book.author,
    addedAt: now,
    chapterTitles: book.chapters.map((chapter) => chapter.title),
    place: { chapter: 0, block: 0 },
    consent: false,
    ...more,
  });
  book.chapters.forEach((chapter, index) => void tx.objectStore('chapters').put(chapter, [id, index]));
  await tx.done;
  return id;
}

const articleId = (id: string) => `lib:${id}`;
export const isArticle = ({ id }: Pick<TextInfo, 'id'>): boolean => id.startsWith('lib:');
export const findArticle = (db: Db, id: string): Promise<TextInfo | undefined> => db.get('texts', articleId(id));

/** 打開文章庫的文章時存一份，之後離線也能讀。內容本來就公開，所以不必再問能不能傳給 Gemini。 */
export async function saveArticle(db: Db, article: LibraryArticle, now: Date): Promise<TextInfo> {
  const saved = await findArticle(db, article.id);
  if (saved) return saved;
  const { source, topic, titleZh, date, url, glossary, title, authors, blocks } = article;
  const id = articleId(article.id);
  await addText(db, { title, author: authors, chapters: [{ title, blocks }] }, now, id, { consent: true, article: { source, topic, date, url, glossary, ...(titleZh && { titleZh }) } });
  return (await db.get('texts', id))!;
}

export async function listTexts(db: Db): Promise<TextInfo[]> {
  return (await db.getAll('texts')).sort((a, b) => b.addedAt.getTime() - a.addedAt.getTime());
}

export const getChapter = (db: Db, id: string, chapter: number): Promise<Chapter | undefined> => db.get('chapters', [id, chapter]);

/** 這次打開 app 以來改過的欄位。書架上的那一份可能還沒更新，整筆寫的時候要補上，才不會蓋掉。 */
const recent = new Map<string, Partial<TextInfo>>();
const remember = (id: string, change: Partial<TextInfo>) => recent.set(id, { ...recent.get(id), ...change });

async function update(db: Db, id: string, change: Partial<TextInfo>): Promise<void> {
  remember(id, change);
  const tx = db.transaction('texts', 'readwrite');
  const text = await tx.store.get(id);
  if (text) void tx.store.put({ ...text, ...change });
  await tx.done;
}

export const savePlace = (db: Db, id: string, place: Place) => update(db, id, { place });
export const finish = (db: Db, id: string, finished: Date) => update(db, id, { finished });
/** 整筆直接寫，不先讀：剛選完就關掉 app 也寫得進去。 */
export async function setTopic(db: Db, text: TextInfo, topic: string): Promise<void> {
  remember(text.id, { topic });
  const tx = db.transaction('texts', 'readwrite');
  void tx.store.put({ ...text, ...recent.get(text.id) });
  tx.commit();
  await tx.done;
}
export const giveConsent = (db: Db, id: string) => update(db, id, { consent: true });

export const saveNote = async (db: Db, id: string, chapter: number, block: number, note: Annotation): Promise<void> =>
  void (await db.put('notes', note, [id, chapter, block]));

export async function getNotes(db: Db, id: string, chapter: number): Promise<Map<number, Annotation>> {
  const range = IDBKeyRange.bound([id, chapter], [id, chapter, []]);
  const tx = db.transaction('notes');
  const [keys, notes] = await Promise.all([tx.store.getAllKeys(range), tx.store.getAll(range)]);
  return new Map(keys.map((key, index) => [key[2], notes[index]!]));
}

/** 整本書不必全讀，前面幾千個字就夠判斷。 */
const SAMPLE = 30_000;

/** 還沒有主題的自動標上。在這台裝置上判斷，內文不會傳出去。 */
export async function listTagged(db: Db): Promise<TextInfo[]> {
  return Promise.all((await listTexts(db)).map(async (text) => {
    if (isArticle(text) || text.topic !== undefined) return text;
    let body = '';
    for (let chapter = 0; chapter < text.chapterTitles.length && body.length < SAMPLE; chapter++) body += (await getChapter(db, text.id, chapter))?.blocks.map((block) => block.text).join('\n') ?? '';
    const topic = guessTopic(text.title, body.slice(0, SAMPLE)) ?? '';
    await update(db, text.id, { topic });
    return { ...text, topic };
  }));
}

/** 每個主題讀過幾篇。文章要讀完；書讀完一節就算。 */
export function topicsRead(texts: readonly TextInfo[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const text of texts) {
    const topic = text.article?.topic ?? text.topic;
    if (topic && (text.finished || text.place.chapter > 0)) counts.set(topic, (counts.get(topic) ?? 0) + 1);
  }
  return counts;
}

export async function removeText(db: Db, id: string): Promise<void> {
  const tx = db.transaction(['texts', 'chapters', 'notes', 'lines'], 'readwrite');
  void tx.objectStore('texts').delete(id);
  void tx.objectStore('chapters').delete(chapterRange(id));
  void tx.objectStore('notes').delete(chapterRange(id));
  const lines = tx.objectStore('lines');
  for (const key of await lines.index('text').getAllKeys(id)) void lines.delete(key);
  await tx.done;
}
