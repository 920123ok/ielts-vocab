import { useState } from 'preact/hooks';
import { BackupError, exportBackup } from '../db/backup';
import { restoreBackup, useLibrary } from '../db/library';
import { dayKey } from '../study/day';

const SAVED_AT = 'backup-at';
const read = () => {
  try {
    return localStorage.getItem(SAVED_AT);
  } catch {
    return null;
  }
};
/** 手機的分享選單不收 .json，所以存成 .txt；有些系統不收中文檔名。 */
const toFile = (content: string, name = '') => new File([content], `ielts-vocab-backup-${name}.txt`, { type: 'text/plain' });
const canShare = navigator.canShare?.({ files: [toFile('')] }) ?? false;

function download(file: File): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

export function Backup() {
  const library = useLibrary();
  const [savedAt, setSavedAt] = useState(read);
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState('');
  if (library.status !== 'ready') return null;

  const run = async (work: () => Promise<string>) => {
    setMessage('');
    setProblem('');
    try {
      setMessage(await work());
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return; // 自己關掉分享選單
      if (error instanceof BackupError) {
        setProblem(error.reason === 'newer' ? '這份備份是新版單字簿做的。請先更新這台的單字簿，再還原。' : '這不是單字簿的備份檔，或檔案壞了。這台的資料沒有變動。');
        return;
      }
      console.error(error);
      setProblem('沒有完成，請再試一次。這台的資料沒有變動。');
    }
  };
  const save = (send: (file: File) => Promise<void> | void, done: string) =>
    run(async () => {
      const now = new Date();
      await send(toFile(await exportBackup(library.db, now), dayKey(now)));
      localStorage.setItem(SAVED_AT, dayKey(now));
      setSavedAt(dayKey(now));
      return done;
    });

  return (
    <section aria-label="備份">
      <h2>備份</h2>
      <p class="lead">{savedAt ? `上次備份：${savedAt.replaceAll('-', '/')}` : '還沒備份過。清掉瀏覽器資料，卡片和進度就會不見。'}</p>
      <div class="import">
        {canShare && <button type="button" onClick={() => save((file) => navigator.share({ files: [file] }), '已交給你選的 app。')}>存到雲端硬碟</button>}
        <button type="button" onClick={() => save(download, '備份檔已下載。')}>下載備份檔</button>
        <label class="button">
          從備份還原
          <input
            type="file"
            class="hidden"
            accept=".txt,.json,text/plain,application/json"
            onChange={(event) => {
              const input = event.currentTarget;
              const file = input.files?.[0];
              if (!file) return;
              void run(async () => {
                const { cards, progress } = await restoreBackup(await file.text());
                return `還原好了：加入 ${cards} 張卡，更新 ${progress} 張卡的進度。`;
              }).finally(() => (input.value = ''));
            }}
          />
        </label>
      </div>
      <p role="status">{message}</p>
      {problem && <p class="problem" role="alert">{problem}</p>}
      <p class="gloss">備份有卡片、複習進度、統計、文章和註解，沒有 Gemini 金鑰和設定。還原時會和這台的資料合併，兩台都背過的卡留比較新的進度。</p>
    </section>
  );
}
