import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Db } from '../db/db';
import { mark, SECTIONS } from '../exam/answers';
import { getWeb, listAttempts, saveAttempt, startAttempt, type Attempt, type Paper } from '../exam/papers';
import { picked, type WebTest } from '../exam/web';
import { useAboveKeyboard } from '../lib/above-keyboard';
import { feel } from '../lib/feel';
import { useStudyTime } from '../study/use-study-time';
import { summary } from './papers';

type Field = HTMLInputElement | HTMLSelectElement;
const clock = (ms: number) => {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};
const isPick = (field: Field) => field.type === 'radio' || field.type === 'checkbox';

/** 網站帶進來的考題。照機考排：左邊文章、右邊題目，底下是題號。 */
export function WebRoom({ db, paper, onClose }: { db: Db; paper: Paper; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const asks = useRef<HTMLDivElement>(null);
  const [test, setTest] = useState<WebTest | null>(null);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const latest = useRef<Attempt | null>(null);
  const [problem, setProblem] = useState('');
  const [part, setPart] = useState(0);
  /** 手機上看的是文章還是題目。 */
  const [front, setFront] = useState<'text' | 'ask'>('text');
  const [now, setNow] = useState(() => Date.now());
  useAboveKeyboard(dialog);
  useStudyTime(db, 'practice');

  const show = (next: Attempt | null) => {
    latest.current = next;
    setAttempt(next);
  };
  useLayoutEffect(() => {
    dialog.current?.showModal();
    dialog.current?.focus();
  }, []);
  useEffect(() => {
    void Promise.all([getWeb(db, paper.id), listAttempts(db, paper.id)]).then(([found, all]) => {
      setTest(found);
      setFront(found.section === 'reading' ? 'text' : 'ask');
      setAttempts(all);
      show(all.find(({ finishedAt }) => !finishedAt) ?? null);
    }).catch((error: unknown) => {
      console.error(error);
      setProblem('打不開這份考題，請從網站再帶一次。');
    });
  }, []);

  const change = (next: Attempt) => {
    show(next);
    setAttempts((all) => [next, ...all.filter(({ id }) => id !== next.id)].sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime()));
    saveAttempt(db, next).catch((error: unknown) => {
      console.error(error);
      setProblem('答案沒有存下來，裝置的儲存空間可能不夠。');
    });
  };
  const running = attempt !== null && !attempt.finishedAt;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [running]);
  const left = attempt ? attempt.endsAt.getTime() - now : 0;
  const finish = (at: Date) => {
    if (!latest.current) return;
    const next = { ...latest.current, finishedAt: at };
    change(next);
    setPart(0);
    setFront('ask');
    const marks = mark(next.answers, next.key, next.changed);
    feel(marks.filter(Boolean).length > marks.length / 2 ? 'right' : 'wrong');
  };
  useEffect(() => {
    if (running && left <= 0) finish(attempt.endsAt);
  }, [running, left <= 0]);

  const marks = attempt?.finishedAt ? mark(attempt.answers, attempt.key, attempt.changed) : null;
  const inside = useMemo(() => test?.parts.map(({ ask }) => [...new Set([...ask.matchAll(/data-n="(\d+)" data-m="(\d+)"/g)].flatMap(([, first, last]) => Array.from({ length: Number(last) - Number(first) + 1 }, (_, at) => Number(first) + at)))].sort((a, b) => a - b)) ?? [], [test]);
  const fields = () => [...asks.current?.querySelectorAll<Field>('[data-n]') ?? []];

  // 題目是網站的 HTML，不歸 Preact 管：答案和批改自己填進去
  useLayoutEffect(() => {
    if (!attempt) return;
    asks.current?.querySelectorAll('.web-key').forEach((one) => one.remove());
    const lastOf = new Map<number, Field>();
    for (const field of fields()) {
      const [first, last] = [Number(field.dataset.n), Number(field.dataset.m)];
      const own = attempt.answers.slice(first - 1, last);
      if (isPick(field)) (field as HTMLInputElement).checked = own.some((one) => one.split(',').includes(field.value));
      else if (field.value !== own[0]) field.value = own[0] ?? '';
      field.disabled = !running;
      const right = marks?.[first - 1];
      if (typeof right === 'boolean' && first === last) field.dataset.right = String(right);
      else delete field.dataset.right;
      lastOf.set(first, field);
    }
    if (!marks) return;
    for (const [first, field] of lastOf) {
      const chips = Array.from({ length: Number(field.dataset.m) - first + 1 }, (_, at) => {
        const right = marks[first - 1 + at];
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'web-key';
        chip.dataset.fix = String(first - 1 + at);
        chip.dataset.right = String(right);
        chip.disabled = right === null;
        chip.ariaLabel = right === null ? `第 ${first + at} 題沒有解答` : `第 ${first + at} 題${right ? '對' : '錯'}，解答 ${attempt.key[first - 1 + at]}，改判`;
        chip.textContent = right === null ? '–' : `${right ? '✓' : '✗'} ${attempt.key[first - 1 + at]}`;
        return chip;
      });
      (isPick(field) ? field.closest('label')! : field).after(...chips);
    }
  }, [attempt, test]);

  const answer = (event: Event) => {
    const field = event.target as Field;
    const own = latest.current;
    if (!own || own.finishedAt || !field.dataset.n) return;
    const span = [Number(field.dataset.n), Number(field.dataset.m)] as const;
    const next = field.type === 'checkbox'
      ? picked(fields().filter((one) => one.dataset.n === field.dataset.n && (one as HTMLInputElement).checked).map(({ value }) => value), span)
      : { [span[0] - 1]: field.value };
    if (!next) return void ((field as HTMLInputElement).checked = false);
    change({ ...own, answers: own.answers.map((old, at) => next[at] ?? old) });
  };
  const open = (to: number) => {
    setPart(to);
    requestAnimationFrame(() => dialog.current?.querySelectorAll('.web-panes > div').forEach((pane) => pane.scrollTo({ top: 0 })));
  };
  const go = (question: number) => {
    setPart(inside.findIndex((all) => all.includes(question)));
    setFront('ask');
    requestAnimationFrame(() => {
      const field = fields().findLast((one) => Number(one.dataset.n) <= question && Number(one.dataset.m) >= question && one.offsetParent) ?? null;
      const top = field && isPick(field) ? fields().find((one) => one.dataset.n === field.dataset.n) : field;
      top?.scrollIntoView({ block: 'center' });
      top?.focus({ preventScroll: true });
    });
  };
  const filled = attempt?.answers.filter((one) => one.trim()).length ?? 0;
  const reading = test?.section === 'reading';

  return (
    <dialog ref={dialog} tabindex={-1} class="exam-room web-room" aria-label="題本" onClose={onClose}>
      <header>
        {running ? <span class="timer" role="timer" data-late={left < 5 * 60_000}>{clock(left)}</span> : <span class="title">{paper.title}</span>}
        {attempt && reading && (
          <fieldset class="segmented" aria-label="看哪一份">
            {([['text', '文章'], ['ask', '題目']] as const).map(([id, label]) => <label key={id}><input type="radio" name="web-front" class="hidden" checked={front === id} onChange={() => setFront(id)} />{label}</label>)}
          </fieldset>
        )}
        <span>
          {running && <button type="button" onClick={() => confirm(`已填 ${filled} 題，要交卷嗎？`) && finish(new Date())}>交卷</button>}
          {attempt && !running && <button type="button" class="quiet" onClick={() => show(null)}>回題本</button>}
          <button type="button" class="quiet" onClick={() => dialog.current?.close()}>關閉</button>
        </span>
      </header>
      {problem && <p class="problem" role="alert">{problem}</p>}
      {test && attempt && !reading && (test.audio ? <div class="player"><audio controls preload="metadata" src={test.audio} /></div> : <p class="problem">這份沒有音檔，請到<a href={paper.web} target="_blank" rel="noreferrer">原網站</a>播放。</p>)}
      {test && !attempt && (
        <div class="web-start">
          <button
            type="button"
            onClick={() => {
              setNow(Date.now());
              setPart(0);
              setFront(reading ? 'text' : 'ask');
              change(startAttempt(paper.id, test.section, 1, new Date(), test.key));
            }}
          >
            {attempts.length > 0 ? '再做一次' : '開始'}（{SECTIONS[test.section].minutes} 分鐘）
          </button>
          <p class="gloss">時間到自動交卷，中途關掉時間照走。</p>
          {attempts.length > 0 && (
            <>
              <h2>作答紀錄</h2>
              <ul class="past">
                {attempts.map((past) => <li key={past.id}><button type="button" class="quiet" onClick={() => show(past)}>{past.startedAt.getMonth() + 1}/{past.startedAt.getDate()}　{summary(past)}</button></li>)}
              </ul>
            </>
          )}
          <p class="gloss"><a href={paper.web} target="_blank" rel="noreferrer">原網頁</a></p>
        </div>
      )}
      {test && attempt && (
        <>
          <div class="web-panes" data-front={front} data-reading={reading}>
            {reading && <div class="web-text" lang="en" tabindex={0} aria-label="文章" role="region">{test.parts.map(({ text }, at) => <article key={at} hidden={at !== part} dangerouslySetInnerHTML={{ __html: text }} />)}</div>}
            <div
              ref={asks} class="web-ask" lang="en" tabindex={0} aria-label="題目" role="region"
              onInput={answer}
              onClick={(event) => {
                const chip = (event.target as Element).closest<HTMLElement>('[data-fix]');
                const own = latest.current;
                if (chip && own && marks) change({ ...own, changed: { ...own.changed, [Number(chip.dataset.fix)]: !marks[Number(chip.dataset.fix)] } });
              }}
            >
              {marks && <p class="web-score" lang="zh-TW" role="status">{summary(attempt)}</p>}
              {test.parts.map(({ ask }, at) => <section key={at} hidden={at !== part} dangerouslySetInnerHTML={{ __html: ask }} />)}
            </div>
          </div>
          <footer class="web-nav">
            {inside.map((questions, at) => (
              <div key={at} data-open={at === part}>
                <button type="button" lang="en" aria-current={at === part} onClick={() => open(at)}>Part {at + 1}{at !== part && <small>{questions.filter((one) => attempt.answers[one - 1]?.trim()).length} / {questions.length}</small>}</button>
                {at === part && (
                  <div class="web-numbers">
                    {questions.map((one) => <button key={one} type="button" aria-label={`到第 ${one} 題`} data-filled={!!attempt.answers[one - 1]?.trim()} data-right={marks?.[one - 1] ?? undefined} onClick={() => go(one)}>{one}</button>)}
                  </div>
                )}
              </div>
            ))}
          </footer>
        </>
      )}
    </dialog>
  );
}
