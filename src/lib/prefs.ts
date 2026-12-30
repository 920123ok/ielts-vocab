import { DEFAULT_LOOK, readLook, type Look } from './look';
import type { Place } from '../data/exam-dates';
import type { Browse } from '../library/browse';
import { DEFAULT_MODEL, MODELS } from '../read/models';
import type { Level } from '../read/annotate';
import type { Practice } from '../study/mode';
import { createStore } from './store';

export type Buzz = 'crisp' | 'soft' | 'heavy' | 'bouncy';
export type Tone = 'default' | 'mech' | 'bubble' | 'press';

export interface Prefs {
  /** bf_emma、bm_george，或 system:<voiceURI>。 */
  voice: string;
  slow: boolean;
  /** 震動的節奏。 */
  buzz: Buzz;
  /** 音效的材質，cuelume 的主題名稱。 */
  tone: Tone;
  /** 音效音量，0 到 100。 */
  volume: number;
  /** 卡片一出現就唸單字；拼字題等答完才唸。 */
  autoSpeak: boolean;
  /** 單字卡上放小圖。 */
  cardPics: boolean;
  /** 複習自己挑的一組時打亂順序。 */
  shuffle: boolean;
  /** Gemini 語音用音質較好的模型，比較慢。 */
  bestVoice: boolean;
  /** 複習時先把下一張的發音準備好。 */
  readyVoice: boolean;
  /** 每天最多學幾張新卡。 */
  newLimit: number;
  /** 每天最多複習幾張。 */
  reviewLimit: number;
  practice: Practice;
  /** 考試日期，2027-03-06；沒填是空字串。 */
  exam: string;
  /** 考試月曆上次看哪個考場。 */
  examPlace: Place;
  /** 閱讀時自動註解看得到的段落。 */
  autoNotes: boolean;
  /** 註解每個字，或只註解值得學的字：後者快很多，其他字查字典。 */
  noteWords: 'all' | 'key';
  /** 讓 Gemini 多想一下再回答，比較慢。 */
  thinking: boolean;
  /** 註解用的 Gemini 模型。 */
  model: string;
  /** 閱讀分頁上次停在哪個書架。 */
  shelf: 'library' | 'mine' | 'papers' | 'essays' | 'videos';
  /** 寫作時邊寫邊標出錯誤。 */
  liveCheck: boolean;
  browse: Browse;
  /** 難字換顏色，從 colourFrom 這一級開始。 */
  colourWords: boolean;
  colourFrom: Level;
  /** 閱讀的字體大小，SIZES 的第幾個。 */
  textSize: number;
  textGap: 'tight' | 'normal' | 'loose';
  textFace: 'serif' | 'sans';
  /** 有譯文的段落一律顯示中文。 */
  showZh: boolean;
  look: Look;
  /** 按按鈕時手機輕輕震一下。 */
  haptics: boolean;
  sounds: boolean;
}

const KEY_GEMINI = 'gemini-key';

/** 金鑰和其他設定分開存，匯出備份時才不會帶到。 */
export const geminiKey = createStore(readKey());

function readKey(): string {
  try {
    return localStorage.getItem(KEY_GEMINI) ?? '';
  } catch {
    return '';
  }
}

export function setGeminiKey(key: string): void {
  geminiKey.set(key);
  if (key) localStorage.setItem(KEY_GEMINI, key);
  else localStorage.removeItem(KEY_GEMINI);
}

const KEY = 'prefs';
const DEFAULTS: Prefs = { voice: 'bf_emma', slow: false, autoSpeak: false, cardPics: true, shuffle: true, buzz: 'crisp', tone: 'default', volume: 50, bestVoice: false, readyVoice: true, newLimit: 20, reviewLimit: 100, practice: 'auto', exam: '', examPlace: 'taipei', autoNotes: true, noteWords: 'all', thinking: false, model: DEFAULT_MODEL, shelf: 'library', liveCheck: true, browse: { tier: 1, topic: '', zhOnly: false, order: 'new' }, colourWords: true, colourFrom: 'B2', textSize: 1, textGap: 'normal', textFace: 'serif', showZh: false, look: DEFAULT_LOOK, haptics: true, sounds: false };

/** 用 localStorage 同步存檔，改完設定馬上關掉 app 也不會遺失。 */
function read(): Prefs {
  try {
    const saved = { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>) };
    saved.look = readLook(saved.look);
    // 選過的模型之後可能從清單拿掉
    return MODELS.some((model) => model.id === saved.model) ? saved : { ...saved, model: DEFAULT_MODEL };
  } catch {
    return DEFAULTS;
  }
}

const prefs = createStore(read());

export const getPrefs = prefs.get;
export const usePrefs = prefs.use;

export function setPrefs(next: Partial<Prefs>): void {
  prefs.set({ ...prefs.get(), ...next });
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs.get()));
  } catch (error) {
    console.error('設定沒有存下來，這次開啟期間仍有效', error);
  }
}
