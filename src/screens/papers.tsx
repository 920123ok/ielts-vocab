import { useEffect, useState } from 'preact/hooks';
import type { ReadyLibrary } from '../db/library';
import { bandFor, mark, SECTIONS } from '../exam/answers';
import { addPaper, listAttempts, listPapers, removePaper, type Attempt, type Paper } from '../exam/papers';
import { isPicture } from '../read/open-file';
import { importProblem } from './import-problem';

type Room = typeof import('./exam-room').ExamRoom;

/** 每次作答的結果，例如「閱讀 31 / 40，約 7 分」。 */
export function summary({ section, answers, key, changed, finishedAt }: Attempt): string {
  const { name } = SECTIONS[section];
  if (!finishedAt) return `${name}　作答中`;
  const marks = mark(answers, key, changed);
  const total = marks.filter((one) => one !== null).length;
  if (total === 0) return `${name}　還沒對答案`;
  const score = marks.filter(Boolean).length;
  const band = bandFor(section, score, total);
  return `${name}　${score} / ${total}${band ? `，約 ${band.length > 1 ? `${band.replace(' ', ' 分')}` : `${band} 分`}` : ''}`;
}

export function Papers({ library: { db } }: { library: ReadyLibrary }) {
  const [papers, setPapers] = useState<{ paper: Paper; last: Attempt | undefined }[] | null>(null);
  const [open, setOpen] = useState<{ paper: Paper; Room: Room } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const refresh = async () => setPapers(await Promise.all((await listPapers(db)).map(async (paper) => ({ paper, last: (await listAttempts(db, paper.id))[0] }))));
  useEffect(() => void refresh(), []);

  // PDF 程式很大，打開題本才下載
  const enter = async (paper: Paper) => {
    setBusy(true);
    setProblem('');
    try {
      const { ExamRoom } = await import('./exam-room');
      setOpen({ paper, Room: ExamRoom });
    } catch {
      setProblem('第一次打開題本要連網路，下載看 PDF 的程式。');
    } finally {
      setBusy(false);
    }
  };
  const add = async (file: File) => {
    setProblem('');
    // 有些檔案開頭會多幾個字，規格允許在前 1024 個位元組內
    if (!(await file.slice(0, 1024).text()).includes('%PDF-')) return setProblem('這個檔案不是 PDF，或檔案壞了。');
    try {
      const paper = await addPaper(db, file, new Date());
      await refresh();
      await enter(paper);
    } catch (error) {
      console.error(error);
      setProblem('沒有存下來，裝置的儲存空間可能不夠。');
    }
  };

  const bring = async (files: readonly File[]) => {
    if (!files.every(isPicture)) return add(files[0]!);
    setProblem('');
    setBusy(true);
    try {
      const { photosToPdf } = await import('../exam/photos');
      await add(await photosToPdf(files));
    } catch (error) {
      setProblem(importProblem(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <label class="button" data-busy={busy}>
        {busy ? '開啟中' : '匯入題本 PDF 或照片'}
        <input
          type="file"
          class="hidden"
          multiple
          accept=".pdf,application/pdf,image/*"
          disabled={busy}
          onChange={(event) => {
            const input = event.currentTarget;
            const files = [...(input.files ?? [])];
            if (files.length) void bring(files).finally(() => (input.value = ''));
          }}
        />
      </label>
      {problem && <p class="problem" role="alert">{problem}</p>}
      <ul class="entries">
        {papers?.map(({ paper, last }) => (
          <li key={paper.id} class="entry">
            <button type="button" class="row" onClick={() => enter(paper)}>
              <span class="word">{paper.title}</span>
              <span class="gloss">{last ? summary(last) : '還沒作答'}</span>
            </button>
            <button
              type="button"
              class="quiet remove"
              aria-label={`刪除 ${paper.title}`}
              onClick={async () => {
                if (!confirm(`要刪除「${paper.title}」、它的音檔和作答紀錄嗎？`)) return;
                await removePaper(db, paper.id);
                await refresh();
              }}
            >
              刪除
            </button>
          </li>
        ))}
      </ul>
      <p class="gloss">官方免費試題：<a href="https://ielts.org/take-a-test/preparation-resources/sample-test-questions" target="_blank" rel="noreferrer">ielts.org</a></p>
      {open && (
        <open.Room
          db={db}
          paper={open.paper}
          onClose={() => {
            setOpen(null);
            void refresh();
          }}
        />
      )}
    </>
  );
}
