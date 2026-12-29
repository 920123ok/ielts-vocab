/** 外觀：配色、明暗、卡片排版、螢光筆顏色。每個選項對應 styles.css 裡 <html> 的 data- 屬性。 */
export const THEMES = [
  { id: 'magazine', label: '雜誌', note: '白紙、深藍字' },
  { id: 'game', label: '遊戲', note: '黃底、綠色' },
  { id: 'night', label: '夜讀', note: '深紫、橘色，固定暗底' },
  { id: 'indigo', label: '靛藍', note: '藍紫漸層' },
  { id: 'rose', label: '玫瑰', note: 'Rosé Pine' },
  { id: 'cat', label: '牛奶糖', note: 'Catppuccin' },
  { id: 'nord', label: '北歐', note: 'Nord' },
  { id: 'gruvbox', label: '舊書', note: 'Gruvbox' },
] as const;
export const MODES = [{ id: 'system', label: '跟系統' }, { id: 'light', label: '亮' }, { id: 'dark', label: '暗' }] as const;
export const LAYOUTS = [{ id: 'centre', label: '置中' }, { id: 'press', label: '報章：靠左，圖在右上' }, { id: 'deck', label: '疊卡：翻完甩出去' }] as const;
export const MARKERS = [
  { id: 'auto', label: '跟配色' }, { id: 'yellow', label: '黃' }, { id: 'green', label: '綠' },
  { id: 'pink', label: '粉紅' }, { id: 'blue', label: '藍' }, { id: 'orange', label: '橘' },
] as const;

export interface Look {
  theme: (typeof THEMES)[number]['id'];
  mode: (typeof MODES)[number]['id'];
  layout: (typeof LAYOUTS)[number]['id'];
  marker: (typeof MARKERS)[number]['id'];
}

export const DEFAULT_LOOK: Look = { theme: 'magazine', mode: 'system', layout: 'centre', marker: 'auto' };

/** 存檔缺欄位或不認得的值，換回預設。 */
export function readLook(saved: unknown): Look {
  const value = (saved && typeof saved === 'object' ? saved : {}) as Partial<Record<keyof Look, unknown>>;
  const pick = <T extends string>(options: readonly { id: T }[], key: keyof Look, fallback: T) => options.find(({ id }) => id === value[key])?.id ?? fallback;
  return {
    theme: pick(THEMES, 'theme', DEFAULT_LOOK.theme),
    mode: pick(MODES, 'mode', DEFAULT_LOOK.mode),
    layout: pick(LAYOUTS, 'layout', DEFAULT_LOOK.layout),
    marker: pick(MARKERS, 'marker', DEFAULT_LOOK.marker),
  };
}

/** 套用到整頁，並讓手機狀態列跟著換色。 */
export function applyLook(look: Look): void {
  const root = document.documentElement;
  Object.assign(root.dataset, look);
  const paper = getComputedStyle(document.body).getPropertyValue('--bar').trim();
  const probe = document.createElement('i');
  probe.style.color = paper;
  root.append(probe);
  const colour = getComputedStyle(probe).color;
  probe.remove();
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) meta.content = colour;
}
