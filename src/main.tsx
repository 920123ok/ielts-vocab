import { render } from 'preact';
import { App } from './app';
import './styles.css';

render(<App />, document.getElementById('app')!);

// 請瀏覽器不要在空間不足時自動清掉複習資料；被拒絕也不影響使用
void navigator.storage?.persist?.().catch(() => {});
