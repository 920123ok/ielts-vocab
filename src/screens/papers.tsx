import { useEffect, useRef, useState } from 'preact/hooks';
import type { ReadyLibrary } from '../db/library';
import { bandFor, mark, QUESTIONS, SECTIONS } from '../exam/answers';
import { addPaper, addWeb, listAttempts, isAway, listPapers, removePaper, type Attempt, type Paper } from '../exam/papers';
import { download, OFFICIAL, type Official } from '../exam/official';
import { grabber, readTest, unpack } from '../exam/web';
import { takeGrabbed } from '../lib/shared';
import { useWide } from '../lib/wide';
import { isPicture } from '../read/open-file';
import { useSync } from '../sync/sync';
import { importProblem } from './import-problem';

type Room = typeof import('./exam-room').ExamRoom;

/** 書籤：在考題網站按一下，整份就帶進來。 */
function Bookmark() {
  const wide = useWide();
  const link = useRef<HTMLAnchorElement>(null);
  const [copied, setCopied] = useState(false);
  const code = grabber(new URL(import.meta.env.BASE_URL, location.href).href);
  useEffect(() => link.current?.setAttribute('href', code), [wide]);
  return (
    <details class="bookmark">
      <summary>從考題網站帶進來</summary>
      {wide ? (
        <p><a ref={link} class="button" onClick={(event) => event.preventDefault()}>存進雅思</a>　拖到書籤列。在考題頁按它，整份就進來。</p>
      ) : (
        <>
          <button type="button" onClick={() => void navigator.clipboard.writeText(code).then(() => setCopied(true))}>{copied ? '已複製' : '複製書籤'}</button>
          <ol>
            <li>隨便加一個書籤，名稱改成「存進雅思」，網址貼上剛複製的。</li>
            <li>在考題頁點網址列，輸入「存進雅思」，點那個書籤。</li>
          </ol>
        </>
      )}
      <p class="gloss">支援 <a href="https://ieltsonlinetests.com/ielts-exam-library" target="_blank" rel="noreferrer">ieltsonlinetests.com</a> 的閱讀和聽力。內容只存在這台裝置。</p>
    </details>
  );
}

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
  const [best, setBest] = useState<{ count: number; top: number } | null>(null);
  const [open, setOpen] = useState<{ paper: Paper; Room: Room } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const refresh = async () => {
    const all = await Promise.all((await listPapers(db)).map(async (paper) => ({ paper, attempts: await listAttempts(db, paper.id) })));
    setPapers(all.map(({ paper, attempts }) => ({ paper, last: attempts[0] })));
    const scores = all.flatMap(({ attempts }) => attempts.filter(({ finishedAt }) => finishedAt).map(({ answers, key, changed }) => mark(answers, key, changed))).filter((marks) => marks.every((one) => one !== null)).map((marks) => marks.filter(Boolean).length);
    setBest(scores.length ? { count: scores.length, top: Math.max(...scores) } : null);
  };
  const { version } = useSync();
  useEffect(() => void (version && refresh()), [version]);
  useEffect(() => {
    void refresh();
    const hash = takeGrabbed();
    if (!hash) return;
    void (async () => {
      const page = await unpack(hash);
      const found = page && readTest(page);
      if (!found) return setProblem('這一頁讀不到考題。請在考題頁按書籤，目前只支援 ieltsonlinetests.com。');
      const paper = await addWeb(db, found, new Date());
      await refresh();
      await enter(paper);
    })().catch((error: unknown) => {
      console.error(error);
      setProblem('沒有存下來，裝置的儲存空間可能不夠。');
    });
  }, []);

  // PDF 程式很大，打開題本才下載
  const enter = async (paper: Paper): Promise<void> => {
    // 成績從另一台同步過來，內容還沒有
    if (await isAway(db, paper.id)) {
      const official = OFFICIAL.find(({ pdf }) => pdf === paper.from);
      if (official) return get(official);
      if (paper.web) window.open(paper.web, '_blank', 'noopener');
      return setProblem(paper.web ? '這份在另一台做的。在打開的考題頁按「存進雅思」，內容就會接上成績。' : '這份的 PDF 在另一台。在這裡匯入同一個檔案，就會接上成績。');
    }
    setBusy(true);
    setProblem('');
    try {
      setOpen({ paper, Room: paper.web ? (await import('./web-room')).WebRoom : (await import('./exam-room')).ExamRoom });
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

  const get = async (official: Official): Promise<void> => {
    setBusy(true);
    setProblem('');
    try {
      const { file, key } = await download(official);
      const [page, second] = official.open;
      const paper = await addPaper(db, file, new Date(), { from: official.pdf, section: official.section, key, page, second });
      await refresh();
      await enter(paper);
    } catch (error) {
      console.error(error);
      setProblem('下載不到。連上網路後再試一次。');
    } finally {
      setBusy(false);
    }
  };
  const fresh = papers ? OFFICIAL.filter(({ pdf }) => !papers.some(({ paper }) => paper.from === pdf)) : [];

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
      <Bookmark />
      {best && <p class="done-papers"><b>{best.count}</b> 份做完　最高 <b>{best.top}</b> / {QUESTIONS}</p>}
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
      <h2>官方考題</h2>
      {fresh.length > 0 && (
        <ul class="entries">
          {fresh.map((official) => (
            <li key={official.pdf} class="entry">
              <button type="button" class="row" disabled={busy} onClick={() => void get(official)}>
                <span class="word">{official.title}</span>
                <span class="gloss">40 題，附解答</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p class="gloss links-line">
        {([['ielts.org', 'https://ielts.org/take-a-test/preparation-resources/sample-test-questions/academic-test'], ['英國文化協會', 'https://takeielts.britishcouncil.org/take-ielts/prepare/free-ielts-english-practice-tests'], ['IDP', 'https://ielts.idp.com/prepare/all-test-types/all-skills/practice-test']] as const).map(([label, href]) => <a key={href} href={href} target="_blank" rel="noreferrer">{label}</a>)}
      </p>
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
