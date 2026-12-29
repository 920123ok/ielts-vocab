import { TABS, type TabId } from '../lib/tabs';

type Unbuilt = Exclude<TabId, 'today' | 'read' | 'cards' | 'settings'>;

const PLAN: Record<Unbuilt, string> = {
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
