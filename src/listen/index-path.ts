import { useEffect, useState } from 'preact/hooks';
import { TOPICS, type Topic } from '../types';
import type { Lecture } from './lectures';
import type { Sample } from './samples';

/** 聽力素材的種類：前四個是雅思聽力的四個部分。 */
export const KINDS = {
  part1: { name: '生活對話', part: 'Part 1', pic: 'speech-balloon' },
  part2: { name: '生活獨白', part: 'Part 2', pic: 'world-map' },
  part3: { name: '課業討論', part: 'Part 3', pic: 'clipboard' },
  part4: { name: '學術演講', part: 'Part 4', pic: 'microphone' },
  ubc: { name: '大學教材', part: '', pic: 'open-book' },
  film: { name: '大學影片', part: '', pic: 'clapper-board' },
  voa: { name: '慢速新聞', part: '', pic: 'newspaper' },
  usage: { name: '英文用法', part: '', pic: 'pencil' },
} as const;
export type Kind = keyof typeof KINDS;
export const SUBJECT: Record<Topic, string> = { 教育: 'graduation-cap', 環境: 'seedling', 科技: 'robot', 健康: 'stethoscope', 社會: 'houses', 經濟: 'money-bag', 文化: 'globe-showing-asia-australia' };

export const SUB_PIC: Record<string, string> = { 氣候與能源: 'high-voltage', 水與河川: 'droplet', 污染與回收: 'factory', 自然與生物: 'butterfly', 地球與天災: 'volcano', 心理與睡眠: 'brain', 疾病與人體: 'microbe', 醫療與公衛: 'hospital', '機器人與 AI': 'robot', 太空: 'rocket', 電腦與未來: 'laptop', 材料與發明: 'light-bulb', 城市與住房: 'cityscape', 網路與媒體: 'mobile-phone', 人與人群: 'busts-in-silhouette', 工作: 'briefcase', 錢與貧富: 'credit-card', 產業與資源: 'gear', 歷史與古蹟: 'amphora', 音樂與藝術: 'violin', 生活與交流: 'handshake' };

export interface Item { kind: Kind; topic: Topic; sub?: string | undefined; done: boolean; sample?: Sample; film?: Lecture }
/** 走到哪一格：先選種類或主題，影片再細分。 */
export interface Path { kind?: Kind; topic?: Topic; sub?: string }
export type Facet = keyof Path;

/** VOA 裡講文法和用字的。 */
const USAGE = new Set('voa-6347919 voa-5316290 voa-5941626 voa-6004907 voa-5963160 voa-6017411 voa-5902698 voa-6620353 voa-6825557 voa-2732061 voa-4886824 voa-2701412 voa-7277846 voa-5996599 voa-7047897 voa-5397845 voa-5603918 voa-7347203 voa-5587249 voa-3294436'.split(' '));

/** 公開課都是一個人講學術題目，和雅思的第四部分一樣。 */
export const kindOf = ({ id, part, by }: Sample): Kind => (part ? `part${part}` as const : by === 'ubc' ? 'ubc' : by ? 'part4' : USAGE.has(id) ? 'usage' : 'voa');
const FEW = 12;
const ORDER: Record<Facet, readonly string[]> = { kind: Object.keys(KINDS), topic: TOPICS, sub: [] };

export interface Tile { id: string; count: number; done: number }
export function tilesOf(items: readonly Item[], facet: Facet): Tile[] {
  const tiles = new Map<string, Tile>();
  for (const item of items) {
    const id = item[facet];
    if (!id) continue;
    const tile = tiles.get(id) ?? { id, count: 0, done: 0 };
    tile.count += 1;
    tile.done += Number(item.done);
    tiles.set(id, tile);
  }
  return [...tiles.values()].sort((a, b) => ORDER[facet].indexOf(a.id) - ORDER[facet].indexOf(b.id));
}
/** 這一格裡的素材；太多就給 next，再分一層。 */
export function narrow(items: readonly Item[], path: Path): { shown: Item[]; next: Facet | undefined } {
  const shown = items.filter((item) => (Object.keys(path) as Facet[]).every((facet) => item[facet] === path[facet]));
  const next = shown.length > FEW ? (['kind', 'topic', 'sub'] as const).find((facet) => !path[facet] && tilesOf(shown, facet).length > 1) : undefined;
  return { shown, next };
}

/** 手機的返回鍵退一層，不會離開這一頁。 */
export function usePath(): [Path, (path: Path) => void] {
  const read = () => ((history.state as { listen?: Path } | null)?.listen ?? {});
  const [path, setPath] = useState<Path>(read);
  useEffect(() => {
    const back = () => setPath(read());
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, []);
  return [path, (next) => {
    history.pushState({ listen: next }, '');
    setPath(next);
  }];
}
