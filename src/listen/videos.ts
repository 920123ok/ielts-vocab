import type { Db } from '../db/db';
import type { QuizAnswers } from './quiz';
import type { Line } from './transcript';

export interface Video {
  /** YouTube 的影片代號；自己的檔案和網路音檔用隨機代號。 */
  id: string;
  title: string;
  /** 還沒有字幕就是空的。 */
  lines: Line[];
  addedAt: Date;
  /** 上次練到第幾句。 */
  line: number;
  /** 不是 YouTube 才有：file 是存在這台裝置的檔案，其他是網址。 */
  from?: string;
  sound?: boolean;
  /** 聽寫到第幾秒，還沒做完才有。 */
  heardTo?: number;
  /** 有題目的示範才有。 */
  quiz?: QuizAnswers;
}

export const listVideos = async (db: Db): Promise<Video[]> => (await db.getAll('videos')).sort((a, b) => b.addedAt.getTime() - a.addedAt.getTime());
/** 馬上 commit，存到一半關掉 app 也寫得進去。 */
export async function saveVideo(db: Db, video: Video, file?: Blob): Promise<void> {
  const tx = db.transaction(['videos', 'media'], 'readwrite');
  void tx.objectStore('videos').put(video);
  if (file) void tx.objectStore('media').put(file, video.id);
  tx.commit();
  await tx.done;
}
export async function removeVideo(db: Db, id: string): Promise<void> {
  const tx = db.transaction(['videos', 'media'], 'readwrite');
  void tx.objectStore('videos').delete(id);
  void tx.objectStore('media').delete(id);
  await tx.done;
}
export const mediaFile = (db: Db, id: string): Promise<Blob | undefined> => db.get('media', id);

const SOUND = /\.(mp3|m4a|m4b|aac|wav|ogg|oga|opus|flac|amr)$/i;
const FILM = /\.(mp4|m4v|mov|webm|mkv|ogv|3gp)$/i;
const CAPTIONS = /\.(srt|vtt|lrc|ass|ssa|txt)$/i;
export const isCaptions = (file: File) => CAPTIONS.test(file.name);
export const isMedia = (file: File) => /^(audio|video)\//.test(file.type) || SOUND.test(file.name) || FILM.test(file.name);
const isSound = (name: string, type = '') => (type ? type.startsWith('audio/') : !FILM.test(name));
const fresh = (title: string): Omit<Video, 'id'> => ({ title, lines: [], addedAt: new Date(), line: 0 });

/** 還不知道片名時先用這個，播放器回報片名後換掉。 */
export const UNNAMED = 'YouTube 影片';
export const fromYouTube = (id: string, title = UNNAMED): Video => ({ ...fresh(title), id });
export const fromFile = (file: File): Video => ({ ...fresh(file.name.replace(/\.[^.]+$/, '')), id: crypto.randomUUID(), from: 'file', sound: isSound(file.name, file.type) });
/** 這個 app 走 https，瀏覽器不讓它讀 http 的檔案。 */
export const fromLink = (link: string, title = decodeURIComponent(new URL(link).pathname.split('/').pop() ?? '').replace(/\.[^.]+$/, '') || new URL(link).hostname): Video =>
  ({ ...fresh(title), id: crypto.randomUUID(), from: link.replace(/^http:/i, 'https:'), sound: isSound(new URL(link).pathname) });
