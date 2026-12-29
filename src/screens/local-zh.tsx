import { useState } from 'preact/hooks';
import { translate, useCanTranslate } from '../read/translate';

/** 按一下在本機翻成中文；瀏覽器不支援時不出現。 */
export function LocalZh({ text, label }: { text: string; label: string }) {
  const can = useCanTranslate();
  const [zh, setZh] = useState('');
  const [status, setStatus] = useState('');
  if (!can) return null;
  if (zh) return <p class="local-zh" lang="zh-Hant-TW">{zh}</p>;
  const run = async () => {
    setStatus('翻譯中');
    try {
      setZh(await translate(text, (done) => setStatus(done < 1 ? `第一次要下載語言檔 ${Math.round(done * 100)}%` : '翻譯中')));
      setStatus('');
    } catch (error) {
      console.error(error);
      setStatus('沒有翻出來，請再按一次');
    }
  };
  return <button type="button" class="local-ask" disabled={/中$|%$/.test(status)} onClick={(event) => { event.stopPropagation(); void run(); }}>{status || label}</button>;
}
