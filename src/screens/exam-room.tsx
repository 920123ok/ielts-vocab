import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Db } from '../db/db';
import { mark, parseKey, QUESTIONS, SECTIONS, type Section } from '../exam/answers';
import { addAudio, getAudio, getPdf, listAttempts, saveAttempt, savePaper, startAttempt, type Attempt, type Paper, type PaperFile } from '../exam/papers';
import { isLocked, openPdf, readWords, type Pdf } from '../exam/pdf';
import { useAboveKeyboard } from '../lib/above-keyboard';
import { useWide } from '../lib/wide';
import { useStudyTime } from '../study/use-study-time';
import { Icon } from './dock-icon';
import { summary } from './papers';
import { Pane } from './pdf-pane';

/** 選擇題和是非題最常填的，手機點一下就好。 */
const QUICK: Record<Section, string[]> = { reading: ['TRUE', 'FALSE', 'NOT GIVEN', 'YES', 'NO', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], listening: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] };
const clock = (ms: number) => {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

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

/** 電腦照機考：文章和題目並排，底下一排題號。手機：文章和題目切換著看，底下固定一題的作答列。 */
export function ExamRoom({ db, paper, onClose }: { db: Db; paper: Paper; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pdf, setPdf] = useState<Pdf | null>(null);
  const [ratio, setRatio] = useState(1.414);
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
  /** 正在寫第幾題，從 0 算。 */
  const [at, setAt] = useState(0);
  const [split, setSplit] = useState(false);
  /** 手機上看的是左邊那份還是右邊那份。 */
  const [front, setFront] = useState<0 | 1>(0);
  const [pen, setPen] = useState(false);
  const [ink, setInk] = useState(paper.ink ?? {});
  // 頁碼、並排和螢光筆會接連改，都接在最新的那份後面
  const kept = useRef(paper);
  const keep = (more: Partial<Paper>) => {
    kept.current = { ...kept.current, ...more };
    savePaper(db, kept.current).catch((error) => {
      console.error(error);
      setProblem('螢光筆和頁碼沒有存下來，裝置的儲存空間可能不夠。');
    });
  };
  const wide = useWide();
  useAboveKeyboard(dialog);
  const [now, setNow] = useState(() => Date.now());
  useStudyTime(db, 'practice');

  useLayoutEffect(() => {
    dialog.current?.showModal();
    dialog.current?.focus();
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
        setSplit(running.section === 'reading');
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
    setSplit(false);
    setFront(0);
    setMessage('');
  };
  const left = attempt ? attempt.endsAt.getTime() - now : 0;
  useEffect(() => {
    if (running && left <= 0) finish(attempt.endsAt);
  }, [running, left <= 0]);

  const start = (section: Section) => {
    setNow(Date.now());
    change(startAttempt(paper.id, section, page, new Date(), paper.key));
    setSheet(false);
    setAt(0);
    setSplit(section === 'reading');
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

  const flags = attempt?.flags ?? [];
  const flag = (index: number) => {
    const now = latest.current;
    if (now) change({ ...now, flags: flags.includes(index) ? flags.filter((one) => one !== index) : [...flags, index] });
  };
  /** 換到那一題，電腦把游標放進格子。 */
  const go = (index: number) => {
    const next = Math.min(QUESTIONS - 1, Math.max(0, index));
    setAt(next);
    if (wide) dialog.current?.querySelector<HTMLInputElement>(`.answers li:nth-child(${next + 1}) input`)?.focus();
  };
  const draw = (number: number, lines: string[]) => {
    const next = { ...kept.current.ink, [number]: lines };
    setInk(next);
    keep({ ink: next });
  };
  const cells = attempt && (
    <div class="cells" role="group" aria-label="題號">
      {attempt.answers.map((answer, index) => (
        <button
          key={index} type="button" aria-label={`到第 ${index + 1} 題`} aria-current={index === at} data-filled={answer.trim() !== ''} data-flag={flags.includes(index)} data-right={marks?.[index] ?? undefined}
          onClick={() => { go(index); if (!wide && running) setSheet(false); }}
        >
          {index + 1}
        </button>
      ))}
    </div>
  );
  const flagButton = (index: number) => <button type="button" class="quiet flag" aria-label={`標記第 ${index + 1} 題`} aria-pressed={flags.includes(index)} onClick={() => flag(index)}><Icon name="flag" /></button>;
  const pane = (which: 0 | 1) => pdf && (
    <Pane
      key={which} pdf={pdf} ratio={ratio} name={which === 0 ? '文章' : '題目'} start={which === 0 ? page : paper.second ?? Math.min(page + 1, pdf.numPages)} ink={ink} pen={pen} onInk={draw}
      onPage={(number) => {
        if (which === 0) setPage(number);
        keep(which === 0 ? { page: number } : { second: number });
      }}
    >
      <button type="button" aria-label="螢光筆" aria-pressed={pen} onClick={() => setPen(!pen)}><Icon name="pen" /></button>
      {which === 0 && wide && <button type="button" aria-label="並排" aria-pressed={split} onClick={() => setSplit(!split)}><Icon name="split" /></button>}
    </Pane>
  );
  const typing = { type: 'text', lang: 'en', autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', spellcheck: false } as const;

  return (
    <dialog ref={dialog} tabindex={-1} class="exam-room" aria-label="題本" onClose={onClose}>
      <header>
        {running ? <span class="timer" role="timer" data-late={left < 5 * 60_000}>{clock(left)}</span> : <span class="title">{paper.title}</span>}
        {split && !wide && (
          <fieldset class="segmented" aria-label="看哪一份">
            {(['文章', '題目'] as const).map((name, which) => <label key={name}><input type="radio" name="exam-front" class="hidden" checked={front === which} onChange={() => setFront(which as 0 | 1)} />{name}</label>)}
          </fieldset>
        )}
        <span>
          {running && <button type="button" onClick={() => confirm(`已填 ${filled} 題，要交卷嗎？`) && finish(new Date())}>交卷</button>}
          <button type="button" class="quiet" onClick={() => dialog.current?.close()}>關閉</button>
        </span>
      </header>
      {problem && <p class="problem" role="alert">{problem}</p>}
      {attempt?.section === 'listening' && audio.length > 0 && <Player files={audio} />}
      <div class="panes" data-split={split && wide} data-front={split ? front : 0}>
        {!pdf && !problem && <p class="lead">開啟中</p>}
        {pane(0)}
        {split && pane(1)}
      </div>

      {(wide || sheet) && (
        <section class="answers" aria-label="答案卡">
          {!attempt ? (
            <>
              <h2>作答</h2>
              <p class="gloss">時間到自動交卷，中途關掉時間照走。</p>
              <div class="import">
                {(paper.section ? [paper.section] : Object.keys(SECTIONS) as Section[]).map((section) => (
                  <button key={section} type="button" disabled={!pdf} onClick={() => start(section)}>{SECTIONS[section].name}（{SECTIONS[section].minutes} 分鐘）</button>
                ))}
              </div>
              {paper.section !== 'reading' && <label class="button plain">
                {audio.length > 0 ? `聽力音檔 ${audio.length} 個` : '加入聽力音檔'}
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
              </label>}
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
          ) : !wide && running ? cells : (
            <>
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
                    <li key={index} data-right={right ?? undefined} aria-current={index === at}>
                      <span>{index + 1}</span>
                      <input
                        {...typing} aria-label={`第 ${index + 1} 題`} enterkeyhint="next"
                        readOnly={!running}
                        value={attempt.answers[index]}
                        onFocus={() => setAt(index)}
                        onInput={(event) => edit('answers', index, event.currentTarget.value)}
                        onKeyDown={(event) => {
                          const by = event.key === 'Enter' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
                          if (!by || event.isComposing) return;
                          event.preventDefault();
                          go(index + by);
                        }}
                      />
                      {marks ? (
                        <>
                          <input {...typing} class="key" aria-label={`第 ${index + 1} 題解答`} placeholder="解答" value={attempt.key[index]} onInput={(event) => edit('key', index, event.currentTarget.value)} />
                          <button type="button" class="quiet" disabled={right === null} aria-label={right === null ? `第 ${index + 1} 題還沒有解答` : `第 ${index + 1} 題${right ? '對' : '錯'}，改判`} onClick={() => change({ ...attempt, changed: { ...attempt.changed, [index]: !right } })}>
                            {right === null ? '–' : right ? '✓' : '✗'}
                          </button>
                        </>
                      ) : flagButton(index)}
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </section>
      )}

      {wide ? attempt && (
        <footer class="strip">
          {cells}
          <button type="button" aria-label="上一題" disabled={at === 0} onClick={() => go(at - 1)}><Icon name="previous" /></button>
          <button type="button" aria-label="下一題" disabled={at === QUESTIONS - 1} onClick={() => go(at + 1)}><Icon name="next" /></button>
        </footer>
      ) : running && !sheet ? (
        <footer class="one">
          <div class="quick-fill">
            {QUICK[attempt.section].map((value) => <button key={value} type="button" lang="en" aria-pressed={attempt.answers[at] === value} onClick={() => edit('answers', at, attempt.answers[at] === value ? '' : value)}>{value}</button>)}
          </div>
          <div class="answer-row">
            <button type="button" aria-label="上一題" disabled={at === 0} onClick={() => go(at - 1)}><Icon name="previous" /></button>
            <button type="button" class="number" aria-label={`第 ${at + 1} 題，打開題號`} onClick={() => setSheet(true)}>{at + 1}</button>
            <input
              {...typing} aria-label={`第 ${at + 1} 題`} enterkeyhint="next" placeholder="答案" value={attempt.answers[at]}
              onInput={(event) => edit('answers', at, event.currentTarget.value)}
              onKeyDown={(event) => { if (event.key === 'Enter' && !event.isComposing) go(at + 1); }}
            />
            {flagButton(at)}
            <button type="button" aria-label="下一題" disabled={at === QUESTIONS - 1} onClick={() => go(at + 1)}><Icon name="next" /></button>
          </div>
        </footer>
      ) : (
        <footer class="open-sheet"><button type="button" aria-expanded={sheet} disabled={!pdf} onClick={() => setSheet(!sheet)}>{sheet ? '收起' : attempt ? '答案卡' : '開始作答'}</button></footer>
      )}
    </dialog>
  );
}
