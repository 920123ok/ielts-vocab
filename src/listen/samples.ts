import type { Tier } from '../library/difficulty';
import type { Topic } from '../types';
import type { Line } from './transcript';
import type { Video } from './videos';

/** 聽力示範。part 是雅思聽力的第幾部分；沒有 part 也沒有 by 就是 VOA。 */
export interface Sample {
  id: string;
  title: string;
  zh?: string;
  part?: 1 | 2 | 3 | 4;
  /** 真人錄音的出處：UBC 的大學英語教材、牛津大學的公開演講、MIT 和耶魯的公開課程。 */
  by?: 'ubc' | 'oxford' | 'mit' | 'yale';
  topic: Topic;
  pic: string;
  tier: Tier;
  seconds: number;
  /** VOA 的音檔直接從 VOA 播放。 */
  audio?: string;
  url?: string;
}

const HOME = `${import.meta.env.BASE_URL}listen/`;
async function load<T>(name: string): Promise<T> {
  const response = await fetch(`${HOME}${name}.json`);
  if (!response.ok) throw new Error(`讀不到 ${name}：${response.status}`);
  return response.json() as Promise<T>;
}
export const loadSamples = () => load<Sample[]>('index');
const PREFIX = 'sample-';
export const sampleId = ({ id }: Sample) => PREFIX + id;
export const isSample = ({ id }: Video) => id.startsWith(PREFIX);

export async function openSample(sample: Sample): Promise<Video> {
  const lines = (await load<[at: number, end: number, text: string][]>(sample.id)).map(([at, end, text]): Line => ({ at, end, text }));
  return { id: sampleId(sample), title: sample.title, lines, addedAt: new Date(), line: 0, sound: true, from: sample.audio ?? new URL(`${HOME}${sample.id}.mp3`, location.href).href };
}
