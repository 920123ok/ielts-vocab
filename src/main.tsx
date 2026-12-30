import { render } from 'preact';
import { App } from './app';
import { feelTaps } from './lib/feel';
import { applyLook } from './lib/look';
import { getPrefs } from './lib/prefs';
import { receiveShared } from './lib/shared';
import { receiveSignIn } from './sync/google';
import { signedIn } from './sync/sync';
import './styles.css';

const back = receiveSignIn();
// 續登入用的小框只負責把結果交回去
if (back !== 'frame') start();

function start(): void {
  signedIn(back);
  receiveShared();
  const look = () => applyLook(getPrefs().look);
  look();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', look);
  // 照時間開關燈：到點就換，手機從口袋拿出來時也看一次
  const byClock = () => {
    const { mode, auto } = getPrefs().look;
    if (mode === 'system' && auto === 'clock') look();
  };
  setInterval(byClock, 30_000);
  document.addEventListener('visibilitychange', byClock);
  feelTaps();
  render(<App />, document.getElementById('app')!);

  // 請瀏覽器不要在空間不足時自動清掉複習資料；被拒絕也不影響使用
  void navigator.storage?.persist?.().catch(() => {});
}
