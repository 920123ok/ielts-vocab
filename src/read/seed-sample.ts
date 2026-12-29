import { SAMPLE, SAMPLE_ID, SAMPLE_NOTES } from '../data/sample';
import type { Db } from '../db/db';
import { addText, saveNote } from './shelf';

/** 註解內容有改就加一，裝過的裝置會換成新的註解。1 是沒有難句等級的舊版，當時存成 true。 */
const VERSION = 2;

/** 第一次開啟時把示範文章放上書架。使用者刪掉後不再放回去。 */
export async function seedSample(db: Db): Promise<void> {
  const seeded = await db.get('meta', 'sample');
  if (seeded === VERSION) return;
  if (!seeded) await addText(db, SAMPLE, new Date(0), SAMPLE_ID);
  if (await db.get('texts', SAMPLE_ID)) await Promise.all(SAMPLE_NOTES.map((note, block) => saveNote(db, SAMPLE_ID, 0, block, note)));
  await db.put('meta', VERSION, 'sample');
}
