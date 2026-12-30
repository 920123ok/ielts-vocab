import source from '../data/lectures.txt?raw';
import type { Topic } from '../types';

/** 各大學放在 YouTube 的公開課，只嵌入播放，不存檔。 */
export interface Lecture {
  /** YouTube 的影片代號。 */
  id: string;
  school: string;
  topic: Topic;
  title: string;
  zh: string;
}

const SCHOOLS: Record<string, string> = { nagoya: '名古屋大學　日本', delft: '台夫特理工大學　荷蘭', uci: '加州大學爾灣分校　美國', cmu: '卡內基美隆大學　美國' };

function read(text: string): Lecture[] {
  let school = '';
  return text.split('\n').filter((line) => line.trim()).flatMap((line) => {
    if (line.startsWith('# ')) {
      school = SCHOOLS[line.slice(2).trim()] ?? '';
      return [];
    }
    const [id = '', topic = '', title = '', zh = ''] = line.split(' | ').map((part) => part.trim());
    return [{ id, school, topic: topic as Topic, title, zh }];
  });
}
export const LECTURES = read(source);
