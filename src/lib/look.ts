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
export const AUTOS = [{ id: 'phone' }, { id: 'clock' }] as const;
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
  /** 自動時照手機設定，還是照時間。 */
  auto: (typeof AUTOS)[number]['id'];
  /** 開燈、關燈的時間：從午夜起算的分鐘，過了午夜接著往上加，一天從清晨 4 點算起。 */
  on: number;
  off: number;
  layout: (typeof LAYOUTS)[number]['id'];
  marker: (typeof MARKERS)[number]['id'];
  stroke: (typeof STROKES)[number]['id'];
  ink: (typeof INKS)[number]['id'];
  font: (typeof FONTS)[number]['id'];
  weight: (typeof WEIGHTS)[number]['id'];
  turn: (typeof TURNS)[number]['id'];
  motion: (typeof MOTIONS)[number]['id'];
}

export const DEFAULT_LOOK: Look = { theme: 'magazine', mode: 'system', auto: 'phone', on: 6 * 60, off: 23 * 60, layout: 'centre', marker: 'auto', stroke: 'half', ink: 'strong', font: 'newsreader', weight: 'regular', turn: 'flip', motion: 'on' };

/** 天空的左右兩端：清晨 4 點到隔天清晨 4 點。 */
export const DAY_START = 4 * 60;
export const DAY_END = 28 * 60;

/** 存檔缺欄位或不認得的值，換回預設。 */
export function readLook(saved: unknown): Look {
  const value = (saved && typeof saved === 'object' ? saved : {}) as Partial<Record<keyof Look, unknown>>;
  const pick = <T extends string>(options: readonly { id: T }[], key: keyof Look, fallback: T) => options.find(({ id }) => id === value[key])?.id ?? fallback;
  const { on, off } = value;
  const fits = typeof on === 'number' && typeof off === 'number' && on >= DAY_START && off <= DAY_END && on < off;
  return {
    ...(fits ? { on, off } : { on: DEFAULT_LOOK.on, off: DEFAULT_LOOK.off }),
    auto: pick(AUTOS, 'auto', DEFAULT_LOOK.auto),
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

/** 早上 6 點、晚上 11 點半。 */
export function clockLabel(minutes: number): string {
  const hour = Math.floor(minutes / 60) % 24;
  const part = hour < 5 ? '凌晨' : hour < 12 ? '早上' : hour < 13 ? '中午' : hour < 18 ? '下午' : '晚上';
  return `${part} ${hour === 0 ? 12 : hour > 12 ? hour - 12 : hour} 點${minutes % 60 ? '半' : ''}`;
}

/** 今天從清晨 4 點算起的分鐘；半夜 1 點是 25 點。 */
export function dayMinutes(now: Date): number {
  const minutes = now.getHours() * 60 + now.getMinutes();
  return minutes < DAY_START ? minutes + 24 * 60 : minutes;
}

/** 自動的時候，現在該不該暗。 */
export function autoDark({ auto, on, off }: Pick<Look, 'auto' | 'on' | 'off'>, now = new Date()): boolean {
  if (auto === 'phone') return matchMedia('(prefers-color-scheme: dark)').matches;
  const today = dayMinutes(now);
  return today < on || today >= off;
}

/** 太陽、月亮離把手至少這麼遠（分鐘），整顆才不會被切到。 */
const INSET = 90;
/** 太陽再早或再晚就貼到山了，停在這裡。 */
const RISE = 6.5 * 60;
const SET = 17.5 * 60;

/**
 * 太陽和月亮在幾點（小時）。高度由樣式照鐘點算，所以永遠走同一條弧線：早上低、中午最高、傍晚低。
 * 拉把手時太陽順著弧線跟過去，平常在現在；靠近把手就停住，整顆留在亮的那一段。
 */
export function skyHours({ on, off }: Pick<Look, 'on' | 'off'>, now: number, held = now): { sun: number; moon: number } {
  const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
  const sun = clamp(clamp(held, RISE, SET), on + INSET, off - INSET);
  // 右邊的夜晚太窄就改到左邊
  const right = off <= DAY_END - INSET;
  const moon = right ? clamp(now > off ? now : (off + DAY_END) / 2, off + 75, DAY_END - 30) : (DAY_START - 10 + on - 75) / 2;
  return { sun: sun / 60, moon: moon / 60 };
}

/** 開關燈：自動時先換成跟現在相反的，再按換另一種，最後回到自動。 */
export function nextMode(mode: Look['mode'], dark: boolean): Look['mode'] {
  const [same, other] = dark ? (['dark', 'light'] as const) : (['light', 'dark'] as const);
  return mode === 'system' ? other : mode === other ? same : 'system';
}

/** 套用到整頁，並讓手機狀態列跟著換色。 */
export function applyLook(look: Look): void {
  const root = document.documentElement;
  const { on: _on, off: _off, ...rest } = look;
  Object.assign(root.dataset, rest, look.mode === 'system' && look.auto === 'clock' && { mode: autoDark(look) ? 'dark' : 'light' });
  const paper = getComputedStyle(document.body).getPropertyValue('--bar').trim();
  const probe = document.createElement('i');
  probe.style.color = paper;
  root.append(probe);
  const colour = getComputedStyle(probe).color;
  probe.remove();
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) meta.content = colour;
}
