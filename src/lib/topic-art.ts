import type { Topic } from '../types';

const FILES: Record<Topic, string> = {
  教育: 'education', 環境: 'environment', 科技: 'technology', 健康: 'health',
  社會: 'society', 經濟: 'economy', 文化: 'culture',
};

/** 主題動圖；匯入的卡沒有對應主題時不顯示。 */
export function topicArt(topics: readonly string[]): { moving: string; still: string } | null {
  const name = topics.map((topic) => FILES[topic as Topic]).find(Boolean);
  if (!name) return null;
  const base = `${import.meta.env.BASE_URL}topics/${name}`;
  return { moving: `${base}.webp`, still: `${base}.still.webp` };
}
