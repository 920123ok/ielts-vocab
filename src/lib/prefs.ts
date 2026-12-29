import { createStore } from './store';

export interface Prefs {
  /** bf_emma、bm_george，或 system:<voiceURI>。 */
  voice: string;
  slow: boolean;
  /** 每天最多學幾張新卡。 */
  newLimit: number;
}

const KEY = 'prefs';
const DEFAULTS: Prefs = { voice: 'bf_emma', slow: false, newLimit: 20 };

/** 用 localStorage 同步存檔，改完設定馬上關掉 app 也不會遺失。 */
function read(): Prefs {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>) };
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
