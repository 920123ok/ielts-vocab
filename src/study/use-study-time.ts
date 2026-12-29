import { useCallback, useLayoutEffect, useRef } from 'preact/hooks';
import { addStudy, type Db } from '../db/db';
import { StudyClock } from './clock';
import type { StudyDay } from './stats';

/** 多久沒動作就當作離開。閱讀時一個畫面會看比較久。 */
const IDLE = { review: 60_000, reading: 180_000, practice: 180_000 };
const SAVE_EVERY = 15_000;

type Change = Partial<Omit<StudyDay, 'day'>>;

/** 元件在畫面上時計時，切走或關閉時存檔。回傳的函式用來加記字數和查字次數。 */
export function useStudyTime(db: Db, kind: keyof typeof IDLE): (change: Change) => void {
  const add = useRef<(change: Change) => void>(() => {});

  // 用 useLayoutEffect：畫面一出現就開始計時
  useLayoutEffect(() => {
    const clock = new StudyClock(IDLE[kind], Date.now());
    let pending: Change = {};
    let savedAt = Date.now();
    let closed = false;

    const save = () => {
      if (Object.values(pending).every((value) => !value)) return;
      const change = pending;
      pending = {};
      savedAt = Date.now();
      addStudy(db, change, new Date()).catch((error) => console.error('學習時間沒有存下來', error));
    };
    add.current = (change) => {
      for (const [key, value] of Object.entries(change) as [keyof Change, number][]) pending[key] = (pending[key] ?? 0) + value;
      // 正在關閉時沒有下一次機會
      if (closed || document.hidden) save();
    };
    const spend = (ms: number) => add.current({ [kind]: ms / 1000 });
    const act = () => {
      spend(clock.tick(Date.now()));
      if (Date.now() - savedAt >= SAVE_EVERY) save();
    };
    const visibility = () => {
      if (document.hidden) {
        spend(clock.pause(Date.now()));
        save();
      } else clock.resume(Date.now());
    };

    const options = { capture: true, passive: true };
    const actions = ['pointerdown', 'keydown', 'scroll'] as const;
    for (const name of actions) window.addEventListener(name, act, options);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      for (const name of actions) window.removeEventListener(name, act, options);
      document.removeEventListener('visibilitychange', visibility);
      spend(clock.pause(Date.now()));
      closed = true;
      save();
    };
  }, [db, kind]);

  return useCallback((change: Change) => add.current(change), []);
}
