import type { Db } from '../db/db';
import type { Line } from './transcript';

export interface Video {
  /** YouTube 的影片代號。 */
  id: string;
  title: string;
  lines: Line[];
  addedAt: Date;
  /** 上次練到第幾句。 */
  line: number;
}

export const listVideos = async (db: Db): Promise<Video[]> => (await db.getAll('videos')).sort((a, b) => b.addedAt.getTime() - a.addedAt.getTime());
export const saveVideo = async (db: Db, video: Video): Promise<void> => void (await db.put('videos', video));
export const removeVideo = (db: Db, id: string): Promise<void> => db.delete('videos', id);
