export const TABS = [
  { id: 'today', label: '今日' },
  { id: 'practice', label: '練習' },
  { id: 'cards', label: '卡片' },
  { id: 'stats', label: '統計' },
  { id: 'settings', label: '設定' },
] as const;

export type TabId = (typeof TABS)[number]['id'];

/** 把網址的 #/xxx 轉成分頁；認不得的一律回到「今日」。 */
export function tabFromHash(hash: string): TabId {
  const id = hash.replace(/^#\/?/, '');
  return TABS.find((tab) => tab.id === id)?.id ?? 'today';
}
