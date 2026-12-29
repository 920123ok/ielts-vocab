import { chainIsOpen } from './trail';
import { useLayoutEffect, useRef } from 'preact/hooks';

/** 聽整個視窗的按鍵。按鈕消失後焦點會離開彈出層，掛在彈出層上會收不到。 */
export function useKeys(onKeyDown: (event: KeyboardEvent) => void): void {
  const latest = useRef(onKeyDown);
  latest.current = onKeyDown;
  // 用 useLayoutEffect：畫面一出現就收得到按鍵
  useLayoutEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (!chainIsOpen()) latest.current(event); // 字串蓋在上面時，下面的卡片不要跟著動
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
}
