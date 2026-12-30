import { chainIsOpen, openChain } from './trail';
import { speak } from '../speech/speak';
import type { Card } from '../types';
import { useLayoutEffect, useRef } from 'preact/hooks';

/** 聽整個視窗的按鍵。按鈕消失後焦點會離開彈出層，掛在彈出層上會收不到。 */
export function useKeys(onKeyDown: (event: KeyboardEvent) => void): void {
  const latest = useRef(onKeyDown);
  latest.current = onKeyDown;
  // 用 useLayoutEffect：畫面一出現就收得到按鍵
  useLayoutEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select')) {
        // 剛點過的選項和開關還有焦點：方向鍵、空白鍵留給它，其他快捷鍵照常
        if (!event.target.matches('[type=radio], [type=checkbox]') || event.key === ' ' || event.key.startsWith('Arrow')) return;
      }
      if (!chainIsOpen()) latest.current(event); // 字串蓋在上面時，下面的卡片不要跟著動
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
}

/** 空白鍵或 Enter；焦點在按鈕上時，讓按鈕自己處理。 */
export const isGo = (event: KeyboardEvent) => (event.key === ' ' || event.key === 'Enter') && !(event.target instanceof HTMLButtonElement);

/** 看卡片時共用的按鍵。句型卡的正面還不能唸，會洩漏答案。 */
export function cardKey(event: KeyboardEvent, card: Card, open: boolean): void {
  const key = event.key.toLowerCase();
  if (key === 's' && !card.pattern) void speak(card.word);
  else if ((key === 's' || key === 'x') && open && card.example) void speak(card.example);
  else if (key === 'c' && open && !card.pattern) openChain(card.word);
}

/** 設定頁的說明。 */
export const SHORTCUTS: readonly [keys: string[], action: string][] = [
  [['Enter', '空白鍵'], '開始複習、看答案；看過答案後再按一次，算「記得」並換下一張'],
  [['1', '2', '3', '4'], '重來、困難、記得、簡單；聽發音選字時是選項'],
  [['Z'], '復原上一次評分'],
  [['S'], '唸單字'],
  [['X'], '唸例句'],
  [['C'], '一串一起記'],
  [['←', '→'], '瀏覽卡片時換上一張、下一張'],
  [['/'], '快速搜尋'],
  [['空白鍵', '←', '→', 'R'], '聽力：播放、上一句、下一句、重聽'],
  [['L', 'H'], '聽力：重複這一句、蓋住字幕'],
  [['Ctrl Enter'], '寫作：採用第一個建議（Mac 按 ⌘ Enter）'],
  [['Alt ↓', 'Alt ↑'], '寫作：下一處、上一處'],
  [['↑', '↓'], '題本：上一題、下一題'],
  [['Esc'], '關閉'],
];
