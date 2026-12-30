import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Db } from '../db/db';
import { useAboveKeyboard } from '../lib/above-keyboard';
import { geminiKey, setPrefs, usePrefs } from '../lib/prefs';
import { resolveSwipe } from '../lib/swipe';
import { useWide } from '../lib/wide';
import { GEMINI_MESSAGE, GeminiError } from '../read/gemini';
import { useStudyTime } from '../study/use-study-time';
import { saveEssay, TASKS, type Essay } from '../write/essays';
import { applyFix, countWords, segments, type Issue } from '../write/issues';
import { CRITERIA, overall, reviewEssay } from '../write/review';
import { useIssues } from '../write/use-issues';
import { Icon } from './dock-icon';
import { Switch } from './switch';

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const nameOf = (issue: Issue) => `${issue.kind}:${issue.text}`;

/** 電腦：題目、稿紙、建議三欄並排。手機：一次一件事，稿紙底下一張建議卡，左右滑換下一處。 */
export function EssayEditor({ db, essay: opened, fresh, onClose }: { db: Db; essay: Essay; fresh: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const sending = useRef<AbortController | null>(null);
  const [essay, setEssay] = useState(opened);
  const latest = useRef(opened);
  /** 帶著範例文字打開、一個字都沒改就關掉的，不留。 */
  const touched = useRef(!fresh);
  const [caret, setCaret] = useState(0);
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [pane, setPane] = useState<'write' | 'score'>('write');
  /** 手機上題目先收成兩行。 */
  const [asked, setAsked] = useState(false);
  const touch = useRef<{ x: number; at: number } | null>(null);
  const wide = useWide();
  useAboveKeyboard(dialog);
  const { liveCheck, model } = usePrefs();
  const key = geminiKey.use();
  useStudyTime(db, 'practice');

  const { text, task, prompt, review } = essay;
  const { issues: all, status } = useIssues(text, liveCheck);
  const issues = all.filter((issue) => !skipped.has(nameOf(issue)));
  // 游標所在的錯優先，沒有就從游標後面找下一個
  const current = issues.find(({ start, end }) => start <= caret && caret <= end) ?? issues.find(({ start }) => start > caret) ?? issues[0];
  const place = current ? issues.indexOf(current) : -1;
  const words = countWords(text);
  const { minutes, words: least } = TASKS[task];

  const change = (more: Partial<Essay>) => {
    touched.current = true;
    latest.current = { ...latest.current, ...more, updatedAt: new Date() };
    setEssay(latest.current);
    // 空白的不留
    if (!latest.current.text.trim()) return;
    saveEssay(db, latest.current).catch((error) => {
      console.error(error);
      setProblem('沒有存下來，裝置的儲存空間可能不夠。');
    });
  };

  useLayoutEffect(() => {
    dialog.current?.showModal();
    field.current?.focus();
    const timer = setInterval(() => {
      if (document.hidden) return;
      latest.current = { ...latest.current, seconds: latest.current.seconds + 1 };
      setEssay(latest.current);
    }, 1000);
    return () => {
      clearInterval(timer);
      sending.current?.abort();
      if (touched.current && latest.current.text.trim()) void saveEssay(db, latest.current).catch(console.error);
    };
  }, []);
  useEffect(() => {
    if (current) dialog.current?.querySelector('mark[data-current]')?.scrollIntoView({ block: 'nearest' });
  }, [current?.start]);

  const fix = (issue: Issue, to: string) => {
    change({ text: applyFix(text, issue, to) });
    setCaret(issue.start + to.length + 1);
  };
  const skip = (issue: Issue) => setSkipped(new Set([...skipped, nameOf(issue)]));
  const step = (by: 1 | -1) => {
    const next = issues[(place + by + issues.length) % issues.length];
    if (next) setCaret(next.start);
  };
  const ask = async () => {
    setBusy(true);
    setProblem('');
    setPane('score');
    sending.current = new AbortController();
    try {
      change({ review: await reviewEssay({ key, model }, latest.current, sending.current.signal) });
    } catch (error) {
      if (sending.current.signal.aborted) return;
      if (!(error instanceof GeminiError)) console.error(error);
      setProblem(error instanceof GeminiError && error.reason !== 'blocked' ? GEMINI_MESSAGE[error.reason] : 'Gemini 沒有批改這一篇，請再試一次。');
    } finally {
      setBusy(false);
    }
  };

  const card = (issue: Issue) => (
    <>
      <p class="kind">{issue.kind}</p>
      <p class="change" lang="en"><del>{issue.text.trim() || '␣'}</del></p>
      <p class="gloss" lang={issue.english ? 'en' : undefined}>{issue.message}</p>
      <div class="acts">
        {issue.fixes.map((to) => <button key={to} type="button" lang="en" onClick={() => fix(issue, to)}>{to.trim() || <span lang="zh-Hant">刪掉</span>}</button>)}
        <button type="button" class="quiet" onClick={() => skip(issue)}>略過</button>
      </div>
    </>
  );
  const calm = !liveCheck ? '模擬考試中，不標錯誤' : status === 'loading' ? '準備文法檢查中' : status === 'failed' ? '文法檢查沒有載入，第一次要連網路' : text.trim() ? '沒有抓到錯誤' : '寫的時候，錯的地方會畫線';

  return (
    <dialog
      ref={dialog}
      class="essay"
      aria-label="寫作"
      data-pane={pane}
      data-asked={Boolean(prompt)}
      onClose={onClose}
      onKeyDown={(event) => {
        if (!current || pane !== 'write') return;
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && current.fixes[0] !== undefined) fix(current, current.fixes[0]);
        else if (event.altKey && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) step(event.key === 'ArrowDown' ? 1 : -1);
        else return;
        event.preventDefault();
      }}
    >
      <header>
        <fieldset class="segmented" aria-label="寫作畫面">
          {([['write', wide ? '建議' : '寫'], ['score', '評分']] as const).map(([id, name]) => <label key={id}><input type="radio" name="essay-pane" class="hidden" checked={pane === id} onChange={() => setPane(id)} />{name}{id === 'write' && issues.length > 0 && <b>{issues.length}</b>}</label>)}
        </fieldset>
        <span class="timer" data-late={essay.seconds > minutes * 60}>{clock(essay.seconds)}<small> / {minutes}:00</small></span>
        <button type="button" class="quiet" onClick={() => dialog.current?.close()}>關閉</button>
      </header>
      {prompt && (
        <section class="prompt" aria-label="題目" data-open={asked}>
          <p lang="en">{prompt}</p>
          <button type="button" class="quiet" aria-expanded={asked} onClick={() => setAsked(!asked)}>{asked ? '收起' : '看題目'}</button>
        </section>
      )}
      <div class="desk">
        <div class="paper">
          <div aria-hidden="true" lang="en">
            {segments(text, issues).map(({ text: part, issue }, index) => (issue ? <mark key={index} data-current={issue === current || undefined}>{part}</mark> : part))}
            {'\n'}
          </div>
          <textarea
            ref={field} lang="en-GB" aria-label="作文" placeholder="開始寫" value={text} spellcheck={false} autocapitalize="sentences" autocorrect="off"
            onInput={(event) => {
              change({ text: event.currentTarget.value });
              setCaret(event.currentTarget.selectionStart);
            }}
            onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
          />
        </div>
      </div>
      <div class="gauge">
        <span class="count" style={{ '--part': Math.min(1, words / least) }} data-enough={words >= least}><strong>{words}</strong> / {least} 字</span>
        <Switch on={liveCheck} onFlip={(on) => setPrefs({ liveCheck: on })}>即時改錯</Switch>
      </div>
      <div class="fix" role="status" aria-label="建議">
        {!current ? <p class="gloss">{calm}</p> : wide ? (
          <ol>
            {issues.map((issue) => (
              <li key={`${issue.start} ${nameOf(issue)}`} aria-current={issue === current}>
                {issue === current ? card(issue) : <button type="button" class="spot" onClick={() => setCaret(issue.start)}><span lang="en">{issue.text.trim() || '␣'}</span><small>{issue.kind}</small></button>}
              </li>
            ))}
          </ol>
        ) : (
          <div
            class="slip"
            key={`${current.start} ${nameOf(current)}`}
            onTouchStart={({ touches: [first] }) => void (touch.current = first ? { x: first.clientX, at: Date.now() } : null)}
            onTouchEnd={({ changedTouches: [end], currentTarget }) => {
              if (!touch.current || !end) return;
              const way = resolveSwipe(end.clientX - touch.current.x, Date.now() - touch.current.at, currentTarget.clientWidth);
              if (way !== 'stay') step(way === 'next' ? 1 : -1);
            }}
          >
            {card(current)}
            {issues.length > 1 && (
              <div class="steps">
                <button type="button" aria-label="上一處" onClick={() => step(-1)}><Icon name="previous" /></button>
                <span>{place + 1} / {issues.length}</span>
                <button type="button" aria-label="下一處" onClick={() => step(1)}><Icon name="next" /></button>
              </div>
            )}
          </div>
        )}
      </div>
      <section class="review-essay" aria-label="評分" aria-busy={busy}>
        {review && !busy && (
          <>
            <h2 aria-label={`約 ${overall(review.scores.map(({ band }) => band))} 分`}><small>約</small>{overall(review.scores.map(({ band }) => band)).toFixed(1)}</h2>
            <dl>
              {review.scores.map(({ band, note }, index) => (
                <div key={index}><dt>{CRITERIA[index]}<strong>{band}</strong></dt><dd><i aria-hidden="true" style={{ '--part': band / 9 }} />{note}</dd></div>
              ))}
            </dl>
            <p class="next-step"><strong>下一步</strong>{review.next}</p>
            {review.fixes.length > 0 && <h3>換個寫法</h3>}
            <ul>
              {review.fixes.map(({ from, to, why }, index) => {
                const at = text.indexOf(from);
                return (
                  <li key={index} data-done={at < 0}>
                    <p class="change" lang="en"><del>{from}</del><ins>{to}</ins></p>
                    <p class="gloss">{why}</p>
                    {at >= 0 && <button type="button" onClick={() => change({ text: text.slice(0, at) + to + text.slice(at + from.length) })}>換成這句</button>}
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {problem && <p class="problem" role="alert">{problem}</p>}
        {key ? (
          <>
            <button type="button" class={review ? 'again' : ''} disabled={busy || words < 20} onClick={ask}>{busy ? '批改中' : review ? '重新評分' : '請 Gemini 評分'}</button>
            <p class="gloss">題目和作文會傳給 Google，分數是 AI 估計。</p>
          </>
        ) : (
          <p class="gloss">到<a href="#/settings" onClick={() => dialog.current?.close()}>設定</a>貼上 Gemini 金鑰，就能評分。</p>
        )}
      </section>
    </dialog>
  );
}
