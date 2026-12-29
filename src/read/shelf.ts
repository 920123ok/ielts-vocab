import type { Db } from '../db/db';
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
}

const chapterRange = (id: string) => IDBKeyRange.bound([id], [id, []]);

export async function addText(db: Db, book: Book, now: Date, id: string = crypto.randomUUID()): Promise<string> {
  const tx = db.transaction(['texts', 'chapters'], 'readwrite');
  void tx.objectStore('texts').put({
    id,
    title: book.title,
    author: book.author,
    addedAt: now,
    chapterTitles: book.chapters.map((chapter) => chapter.title),
    place: { chapter: 0, block: 0 },
    consent: false,
  });
  book.chapters.forEach((chapter, index) => void tx.objectStore('chapters').put(chapter, [id, index]));
  await tx.done;
  return id;
}

export async function listTexts(db: Db): Promise<TextInfo[]> {
  return (await db.getAll('texts')).sort((a, b) => b.addedAt.getTime() - a.addedAt.getTime());
}

export const getChapter = (db: Db, id: string, chapter: number): Promise<Chapter | undefined> => db.get('chapters', [id, chapter]);

async function update(db: Db, id: string, change: Partial<TextInfo>): Promise<void> {
  const tx = db.transaction('texts', 'readwrite');
  const text = await tx.store.get(id);
  if (text) void tx.store.put({ ...text, ...change });
  await tx.done;
}

export const savePlace = (db: Db, id: string, place: Place) => update(db, id, { place });
export const giveConsent = (db: Db, id: string) => update(db, id, { consent: true });

export const saveNote = async (db: Db, id: string, chapter: number, block: number, note: Annotation): Promise<void> =>
  void (await db.put('notes', note, [id, chapter, block]));

export async function getNotes(db: Db, id: string, chapter: number): Promise<Map<number, Annotation>> {
  const range = IDBKeyRange.bound([id, chapter], [id, chapter, []]);
  const tx = db.transaction('notes');
  const [keys, notes] = await Promise.all([tx.store.getAllKeys(range), tx.store.getAll(range)]);
  return new Map(keys.map((key, index) => [key[2], notes[index]!]));
}

export async function removeText(db: Db, id: string): Promise<void> {
  const tx = db.transaction(['texts', 'chapters', 'notes'], 'readwrite');
  void tx.objectStore('texts').delete(id);
  void tx.objectStore('chapters').delete(chapterRange(id));
  void tx.objectStore('notes').delete(chapterRange(id));
  await tx.done;
}
