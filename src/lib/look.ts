/** 外觀：配色、明暗、排版、字型、螢光筆和動畫。每個選項對應 styles.css 裡 <html> 的 data- 屬性。 */
export const THEMES = [
  { id: 'magazine', label: '雜誌', note: '最初的版本，亮是白紙，暗是深藍' },
  { id: 'game', label: '遊戲', note: '黃底、綠色' },
  { id: 'night', label: '夜讀', note: '亮是白紙，暗是深紫配橘色' },
  { id: 'indigo', label: '靛藍', note: '藍紫漸層' },
  { id: 'rose', label: '玫瑰', note: 'Rosé Pine' },
  { id: 'cat', label: '牛奶糖', note: 'Catppuccin' },
  { id: 'nord', label: '北歐', note: 'Nord' },
  { id: 'gruvbox', label: '舊書', note: 'Gruvbox' },
] as const;
export const MODES = [{ id: 'system', label: '自動' }, { id: 'light', label: '亮' }, { id: 'dark', label: '暗' }] as const;
export const LAYOUTS = [{ id: 'centre', label: '置中' }, { id: 'press', label: '報章：靠左，圖在右上' }, { id: 'deck', label: '疊卡：一疊卡片' }] as const;
export const MARKERS = [
  { id: 'auto', label: '跟配色' }, { id: 'yellow', label: '黃' }, { id: 'green', label: '綠' },
  { id: 'pink', label: '粉紅' }, { id: 'blue', label: '藍' }, { id: 'orange', label: '橘' },
] as const;
export const STROKES = [{ id: 'thin', label: '細線' }, { id: 'half', label: '半高' }, { id: 'full', label: '整行' }] as const;
export const INKS = [{ id: 'light', label: '淡' }, { id: 'medium', label: '適中' }, { id: 'strong', label: '濃' }] as const;
export const FONTS = [
  { id: 'newsreader', label: '雜誌', note: 'Newsreader' }, { id: 'literata', label: '電子書', note: 'Literata' }, { id: 'lora', label: '文藝', note: 'Lora' },
  { id: 'nunito', label: '圓體', note: 'Nunito' }, { id: 'atkinson', label: '好認', note: 'Atkinson' },
] as const;
export const WEIGHTS = [{ id: 'light', label: '細' }, { id: 'regular', label: '一般' }, { id: 'bold', label: '粗' }] as const;
export const TURNS = [{ id: 'flip', label: '整張翻面' }, { id: 'unfold', label: '往下展開' }] as const;
export const MOTIONS = [{ id: 'on', label: '開' }, { id: 'off', label: '關' }] as const;

export interface Look {
  theme: (typeof THEMES)[number]['id'];
  mode: (typeof MODES)[number]['id'];
  layout: (typeof LAYOUTS)[number]['id'];
  marker: (typeof MARKERS)[number]['id'];
  stroke: (typeof STROKES)[number]['id'];
  ink: (typeof INKS)[number]['id'];
  font: (typeof FONTS)[number]['id'];
  weight: (typeof WEIGHTS)[number]['id'];
  turn: (typeof TURNS)[number]['id'];
  motion: (typeof MOTIONS)[number]['id'];
}

export const DEFAULT_LOOK: Look = { theme: 'magazine', mode: 'system', layout: 'centre', marker: 'auto', stroke: 'half', ink: 'strong', font: 'newsreader', weight: 'regular', turn: 'flip', motion: 'on' };

/** 存檔缺欄位或不認得的值，換回預設。 */
export function readLook(saved: unknown): Look {
  const value = (saved && typeof saved === 'object' ? saved : {}) as Partial<Record<keyof Look, unknown>>;
  const pick = <T extends string>(options: readonly { id: T }[], key: keyof Look, fallback: T) => options.find(({ id }) => id === value[key])?.id ?? fallback;
  return {
    theme: pick(THEMES, 'theme', DEFAULT_LOOK.theme),
    mode: pick(MODES, 'mode', DEFAULT_LOOK.mode),
    layout: pick(LAYOUTS, 'layout', DEFAULT_LOOK.layout),
    marker: pick(MARKERS, 'marker', DEFAULT_LOOK.marker),
    stroke: pick(STROKES, 'stroke', DEFAULT_LOOK.stroke),
    ink: pick(INKS, 'ink', DEFAULT_LOOK.ink),
    font: pick(FONTS, 'font', DEFAULT_LOOK.font),
    weight: pick(WEIGHTS, 'weight', DEFAULT_LOOK.weight),
    turn: pick(TURNS, 'turn', DEFAULT_LOOK.turn),
    motion: pick(MOTIONS, 'motion', DEFAULT_LOOK.motion),
  };
}

/** 開關燈：自動時先換成跟現在相反的，再按換另一種，最後回到自動。 */
export function nextMode(mode: Look['mode'], systemDark: boolean): Look['mode'] {
  const [same, other] = systemDark ? (['dark', 'light'] as const) : (['light', 'dark'] as const);
  return mode === 'system' ? other : mode === other ? same : 'system';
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
