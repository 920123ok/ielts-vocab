import { useEffect, useState } from 'preact/hooks';

/** Chromium 才有的事件，TypeScript 內建型別沒有收錄。 */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

// 事件可能在元件掛載前就觸發，所以在模組載入時就開始聽
let pending: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  pending = event as BeforeInstallPromptEvent;
  notify();
});
window.addEventListener('appinstalled', () => {
  pending = null;
  notify();
});

export function useInstall() {
  const [, refresh] = useState(0);
  useEffect(() => {
    const fn = () => refresh((n) => n + 1);
    listeners.add(fn);
    fn();
    return () => void listeners.delete(fn);
  }, []);

  return {
    standalone: window.matchMedia('(display-mode: standalone)').matches,
    canInstall: pending !== null,
    async install() {
      const event = pending;
      pending = null; // 每個事件只能用一次
      notify();
      await event?.prompt();
    },
  };
}
