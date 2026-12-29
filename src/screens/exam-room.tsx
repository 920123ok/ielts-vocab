import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Db } from '../db/db';
import { mark, parseKey, QUESTIONS, SECTIONS, type Section } from '../exam/answers';
import { addAudio, getAudio, getPdf, listAttempts, saveAttempt, savePage, startAttempt, type Attempt, type Paper, type PaperFile } from '../exam/papers';
import { drawPage, isLocked, openPdf, readWords, type Pdf } from '../exam/pdf';
import { useStudyTime } from '../study/use-study-time';
import { summary } from './papers';

const ZOOMS = [1, 1.5, 2, 3];
const clock = (ms: number) => {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

/** 看得到附近才畫，離開就清掉，幾百頁的題本也不會吃光記憶體。 */
function Page({ pdf, number, width, ratio }: { pdf: Pdf; number: number; width: number; ratio: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setNear(entry!.isIntersecting), { root: canvas.current!.closest('.pages'), rootMargin: '100% 0px' });
    observer.observe(canvas.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const element = canvas.current!;
    if (!near || width === 0) return;
    const cancel = drawPage(pdf, number, element, width);
    return () => {
      cancel();
      element.width = element.height = 0;
    };
  }, [near, pdf, number, width]);
  return <canvas ref={canvas} data-page={number} role="img" aria-label={`第 ${number} 頁`} style={{ width: `${width}px`, height: `${width * ratio}px` }} />;
}

function Player({ files }: { files: readonly PaperFile[] }) {
  const [index, setIndex] = useState(0);
  const file = files[index];
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!file) return;
    const next = URL.createObjectURL(file.data);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return (
    <div class="player">
      {files.length > 1 && (
        <select aria-label="音檔" value={index} onChange={(event) => setIndex(Number(event.currentTarget.value))}>
          {files.map(({ id, name }, at) => <option key={id} value={at}>{name}</option>)}
        </select>
      )}
      <audio controls src={url} />
    </div>
  );
}

export function ExamRoom({ db, paper, onClose }: { db: Db; paper: Paper; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pages = useRef<HTMLDivElement>(null);
  const [pdf, setPdf] = useState<Pdf | null>(null);
  const [ratio, setRatio] = useState(1.414);
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(0);
  const [page, setPage] = useState(paper.page);
  const [problem, setProblem] = useState('');
  const [message, setMessage] = useState('');
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  // 打字很快時畫面還沒重畫，修改一律接在最新的那份後面，才不會蓋掉前一格
  const latest = useRef<Attempt | null>(null);
  const show = (next: Attempt | null) => {
    latest.current = next;
    setAttempt(next);
  };
  const [audio, setAudio] = useState<PaperFile[]>([]);
  const [sheet, setSheet] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useStudyTime(db, 'practice');

  useLayoutEffect(() => {
    dialog.current?.showModal();
    dialog.current?.focus();
    const observer = new ResizeObserver(() => setWidth(pages.current!.clientWidth));
    observer.observe(pages.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let opened: Pdf | undefined;
    let closed = false;
    void (async () => {
      const [file, all, sounds] = await Promise.all([getPdf(db, paper.id), listAttempts(db, paper.id), getAudio(db, paper.id)]);
      if (closed) return;
      setAttempts(all);
      setAudio(sounds);
      const running = all.find(({ finishedAt }) => !finishedAt);
      if (running) {
        show(running);
        setSheet(true);
      }
      opened = await openPdf(file!);
      const { width: wide, height } = (await opened.getPage(1)).getViewport({ scale: 1 });
      if (closed) return void opened.loadingTask.destroy();
      setRatio(height / wide);
      setPdf(opened);
    })().catch((error: unknown) => {
      if (!isLocked(error)) console.error(error);
      setProblem(isLocked(error) ? '這份 PDF 有密碼，打不開。請先存成沒有密碼的版本再匯入。' : '這份 PDF 打不開，檔案可能壞了；第一次打開也需要網路。');
    });
    return () => {
      closed = true;
      void opened?.loadingTask.destroy();
    };
  }, []);

  const wide = width * ZOOMS[zoom]!;
  const goTo = (number: number) => pages.current?.querySelector(`[data-page='${number}']`)?.scrollIntoView();
  // 開啟和縮放後回到同一頁
  useLayoutEffect(() => {
    if (pdf && wide > 0) goTo(page);
  }, [pdf, wide]);
  useEffect(() => void savePage(db, paper.id, page), [page]);

  const running = attempt !== null && !attempt.finishedAt;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [running]);

  /** 每改一格就存，關掉 app 也不會遺失。 */
  const change = (next: Attempt) => {
    show(next);
    setAttempts((all) => [next, ...all.filter(({ id }) => id !== next.id)].sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime()));
    saveAttempt(db, next).catch((error) => {
      console.error(error);
      setProblem('答案沒有存下來，裝置的儲存空間可能不夠。');
    });
  };
  const finish = (at: Date) => {
    if (!latest.current) return;
    change({ ...latest.current, finishedAt: at });
    setSheet(true);
    setMessage('');
  };
  const left = attempt ? attempt.endsAt.getTime() - now : 0;
  useEffect(() => {
    if (running && left <= 0) finish(attempt.endsAt);
  }, [running, left <= 0]);

  const start = (section: Section) => {
    setNow(Date.now());
    change(startAttempt(paper.id, section, page, new Date()));
    setSheet(true);
  };
  const readKey = async () => {
    if (!pdf) return;
    const found = parseKey(await readWords(pdf, page));
    const attempt = latest.current;
    if (!attempt) return;
    // 解答常跨兩頁：已經有的不覆蓋，翻頁再按一次會補上其他題
    const key = attempt.key.map((own, index) => own || (found.get(index + 1) ?? ''));
    const added = key.filter((value, index) => value !== attempt.key[index]).length;
    change({ ...attempt, key });
    setMessage(added > 0 ? `讀到 ${added} 題的解答。和 PDF 對一下，讀錯的可以直接改。` : found.size > 0 ? '這頁的題號都已經有解答了。' : `第 ${page} 頁讀不到解答。請翻到解答頁再按；如果是掃描的圖片，要自己填。`);
  };

  const marks = attempt?.finishedAt ? mark(attempt.answers, attempt.key, attempt.changed) : null;
  const filled = attempt?.answers.filter((answer) => answer.trim()).length ?? 0;
  const edit = (list: 'answers' | 'key', index: number, value: string) => {
    const now = latest.current;
    if (now) change({ ...now, [list]: now[list].map((own, at) => (at === index ? value : own)) });
  };

  return (
    <dialog ref={dialog} tabindex={-1} class="exam-room" aria-label="題本" data-sheet={sheet} onClose={onClose}>
      <header>
        {running ? <span class="timer" role="timer" data-late={left < 5 * 60_000}>{clock(left)}</span> : <span class="title">{paper.title}</span>}
        <span>
          {running && <button type="button" onClick={() => confirm(`已填 ${filled} 題，要交卷嗎？`) && finish(new Date())}>交卷</button>}
          <button type="button" class="quiet" onClick={() => dialog.current?.close()}>關閉</button>
        </span>
      </header>
      {problem && <p class="problem" role="alert">{problem}</p>}
      <div
        ref={pages}
        class="pages"
        tabindex={0}
        onScroll={(event) => {
          const { top, left: x, height } = event.currentTarget.getBoundingClientRect();
          const at = document.elementsFromPoint(x + 8, top + height / 3).find((element) => element instanceof HTMLCanvasElement);
          if (at) setPage(Number((at as HTMLElement).dataset['page']));
        }}
      >
        {!pdf && !problem && <p class="lead">開啟中</p>}
        {pdf && wide > 0 && Array.from({ length: pdf.numPages }, (_, index) => <Page key={index} pdf={pdf} number={index + 1} width={wide} ratio={ratio} />)}
      </div>

      {sheet && (
        <section class="answers" aria-label="答案卡">
          {!attempt ? (
            <>
              <h2>作答</h2>
              <p class="gloss">先翻到題目那一頁。時間到會自動交卷；中途關掉，時間照走。</p>
              <div class="import">
                {(Object.keys(SECTIONS) as Section[]).map((section) => (
                  <button key={section} type="button" disabled={!pdf} onClick={() => start(section)}>{SECTIONS[section].name}（{SECTIONS[section].minutes} 分鐘）</button>
                ))}
              </div>
              <label class="button plain">
                加入聽力音檔
                <input
                  type="file"
                  class="hidden"
                  accept="audio/*,.mp3,.m4a"
                  multiple
                  onChange={(event) => {
                    const input = event.currentTarget;
                    void addAudio(db, paper.id, [...(input.files ?? [])])
                      .then(async () => setAudio(await getAudio(db, paper.id)), () => setProblem('音檔沒有存下來，裝置的儲存空間可能不夠。'))
                      .finally(() => (input.value = ''));
                  }}
                />
              </label>
              {audio.length > 0 && <p class="gloss">已有 {audio.length} 個音檔</p>}
              {attempts.length > 0 && (
                <>
                  <h2>作答紀錄</h2>
                  <ul class="past">
                    {attempts.map((past) => (
                      <li key={past.id}>
                        <button type="button" class="quiet" onClick={() => show(past)}>{past.startedAt.getMonth() + 1}/{past.startedAt.getDate()}　{summary(past)}</button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          ) : (
            <>
              {attempt.section === 'listening' && audio.length > 0 && <Player files={audio} />}
              {marks && (
                <div class="score">
                  <p role="status">{message || summary(attempt)}</p>
                  {message && marks.some((one) => one !== null) && <p>{summary(attempt)}</p>}
                  {!attempt.key.every(Boolean) && <button type="button" onClick={readKey}>讀第 {page} 頁的解答</button>}
                  <button type="button" class="quiet" onClick={() => { show(null); setMessage(''); }}>回題本</button>
                </div>
              )}
              <ol>
                {Array.from({ length: QUESTIONS }, (_, index) => {
                  const right = marks?.[index];
                  return (
                    <li key={index} data-right={right ?? undefined}>
                      <span>{index + 1}</span>
                      <input
                        type="text" lang="en" aria-label={`第 ${index + 1} 題`} autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck={false} enterkeyhint="next"
                        readOnly={!running}
                        value={attempt.answers[index]}
                        onInput={(event) => edit('answers', index, event.currentTarget.value)}
                        onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.closest('li')!.nextElementSibling?.querySelector('input')?.focus()}
                      />
                      {marks && (
                        <>
                          <input type="text" lang="en" class="key" aria-label={`第 ${index + 1} 題解答`} autocapitalize="off" autocomplete="off" spellcheck={false} placeholder="解答" value={attempt.key[index]} onInput={(event) => edit('key', index, event.currentTarget.value)} />
                          <button type="button" class="quiet" disabled={right === null} aria-label={right === null ? `第 ${index + 1} 題還沒有解答` : `第 ${index + 1} 題${right ? '對' : '錯'}，改判`} onClick={() => change({ ...attempt, changed: { ...attempt.changed, [index]: !right } })}>
                            {right === null ? '–' : right ? '✓' : '✗'}
                          </button>
                        </>
                      )}
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </section>
      )}

      <footer>
        <button type="button" aria-label="縮小" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}>−</button>
        <button type="button" aria-label="放大" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)}>+</button>
        <label>
          <input type="number" inputmode="numeric" aria-label="頁碼" disabled={!pdf} min={1} max={pdf?.numPages ?? 1} value={page} onChange={(event) => goTo(Math.min(pdf?.numPages ?? 1, Math.max(1, event.currentTarget.valueAsNumber || 1)))} />
          / {pdf?.numPages ?? '–'}
        </label>
        <button type="button" class="main" aria-expanded={sheet} onClick={() => setSheet(!sheet)}>{sheet ? '收起' : attempt ? `答案卡 ${filled}/${QUESTIONS}` : '開始作答'}</button>
      </footer>
    </dialog>
  );
}
