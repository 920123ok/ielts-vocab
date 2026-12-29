import { useEffect, useState } from 'preact/hooks';

/** 畫面之間共用的狀態；set 之後，用到 use() 的畫面會重畫。 */
export function createStore<T>(value: T) {
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next: T) {
      value = next;
      listeners.forEach((fn) => fn());
    },
    use(): T {
      const [, redraw] = useState(0);
      useEffect(() => {
        const update = () => redraw((n) => n + 1);
        listeners.add(update);
        update(); // 補上掛載前的變動
        return () => void listeners.delete(update);
      }, []);
      return value;
    },
  };
}
