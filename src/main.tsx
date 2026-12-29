import { render } from 'preact';
import { App } from './app';
import { loadPrefs } from './lib/prefs';
import './styles.css';

render(<App />, document.getElementById('app')!);

// 請瀏覽器不要在空間不足時自動清掉複習資料；被拒絕也不影響使用
void navigator.storage?.persist?.().catch(() => {});

loadPrefs().catch((error) => console.error('讀不到設定，使用預設值', error));
