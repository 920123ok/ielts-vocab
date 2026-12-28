import { TABS, type TabId } from '../lib/tabs';

type Unbuilt = Exclude<TabId, 'today' | 'cards' | 'settings'>;

const PLAN: Record<Unbuilt, string> = {
  practice: '看英文想中文會在第 3 階段加入，拼字和聽發音選字在第 4 階段。',
  stats: '複習量、保留率和連續天數會在第 6 階段加入。',
};

export function Coming({ tab }: { tab: Unbuilt }) {
  return (
    <>
      <h1>{TABS.find((t) => t.id === tab)!.label}</h1>
      <p class="lead">{PLAN[tab]}</p>
    </>
  );
}
