import source from '../data/lectures.txt?raw';
import type { Topic } from '../types';

/** 各大學放在 YouTube 的公開課，只嵌入播放，不存檔。 */
export interface Lecture {
  /** YouTube 的影片代號。 */
  id: string;
  school: string;
  topic: Topic;
  /** 主題底下再分一層，例如環境的「水與河川」。 */
  sub?: string;
  title: string;
  zh: string;
  /** 學校自己放文字稿的網頁。 */
  script?: string;
}

const SCHOOLS: Record<string, string> = { nagoya: '名古屋大學　日本', delft: '台夫特理工大學　荷蘭', uci: '加州大學爾灣分校　美國', cmu: '卡內基美隆大學　美國', sydney: '雪梨大學　澳洲', penn: '賓州大學華頓商學院　美國', mcgill: '麥基爾大學　加拿大', waterloo: '滑鐵盧大學　加拿大', anu: '澳洲國立大學　澳洲', tum: '慕尼黑工業大學　德國', gresham: '格雷沙姆學院　英國' };
const scriptUrl = (school: string, page: string) => (school === SCHOOLS.gresham ? `https://www.gresham.ac.uk/watch-now/${page}` : `https://www.sydney.edu.au/engage/events-sponsorships/sydney-ideas/${page}.html`);

function read(text: string): Lecture[] {
  let school = '';
  return text.split('\n').filter((line) => line.trim()).flatMap((line) => {
    if (line.startsWith('# ')) {
      school = SCHOOLS[line.slice(2).trim()] ?? '';
      return [];
    }
    const [id = '', subject = '', title = '', zh = '', script] = line.split(' | ').map((part) => part.trim());
    const [topic, sub] = subject.split('／');
    return [{ id, school, topic: topic as Topic, ...(sub && { sub }), title, zh, ...(script && { script: scriptUrl(school, script) }) }];
  });
}
export const LECTURES = read(source);
