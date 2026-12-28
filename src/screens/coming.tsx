import { TABS, type TabId } from '../lib/tabs';

const PLAN: Record<Exclude<TabId, 'today'>, string> = {
  practice: '看英文想中文會在第 3 階段加入，拼字和聽發音選字在第 4 階段。',
  cards: '50 張示範卡和卡片庫會在第 2 階段加入。',
  stats: '複習量、保留率和連續天數會在第 6 階段加入。',
  settings: '新卡上限會在第 3 階段加入，匯入和備份在第 7 階段。',
};

export function Coming({ tab }: { tab: Exclude<TabId, 'today'> }) {
  return (
    <>
      <h1>{TABS.find((t) => t.id === tab)!.label}</h1>
      <p class="lead">{PLAN[tab]}</p>
    </>
  );
}
