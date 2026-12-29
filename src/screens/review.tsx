import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { answerCard, undoAnswer, type Answered, type ReadyLibrary } from '../db/library';
import { cardKey, isGo, useKeys } from '../lib/keys';
import { usePrefs } from '../lib/prefs';
import { burst, feel } from '../lib/feel';
import { toss, useTurn } from '../lib/toss';
import { prepare, stopSpeaking } from '../speech/speak';
import { finishedTitle, formatInterval, formatNext } from '../study/interval';
import { buildQueue } from '../study/queue';
import type { Progress, Rating } from '../study/schedule';
import { useStudyTime } from '../study/use-study-time';
import { checkSpelling, choicesFor, modeFor } from '../study/mode';
import { Face } from './face';
import { NextUp } from './next-up';
import { Listening, Spelling, SPELLING_FORM } from './question';

const RATINGS: { rating: Rating; label: string }[] = [
  { rating: 1, label: '重來' },
  { rating: 2, label: '困難' },
  { rating: 3, label: '記得' },
  { rating: 4, label: '簡單' },
];

export function Review({ library, only, onClose }: { library: ReadyLibrary; only?: ReadonlySet<string>; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { newLimit, reviewLimit, practice, shuffle } = usePrefs();
  /** 開始時抽好每張卡的順序，評分後重排也不會跳。 */
  const [order] = useState(() => new Map(library.cards.map(({ id }) => [id, Math.random()])));
  const [now, setNow] = useState(() => new Date());
  const [revealed, setRevealed] = useState<{ cardId: string; before: Progress | undefined; at: Date; input?: string } | null>(null);
  const [history, setHistory] = useState<Answered[]>([]);
  const [direction, setDirection] = useState<'next' | 'previous' | null>(null);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  /** 評分還在存時按了復原，存完馬上做。 */
  const undoNext = useRef(false);
  /** 剛復原的卡，評分之前一直排第一。 */
  const [returned, setReturned] = useState<string | null>(null);

  useLayoutEffect(() => {
    dialog.current?.showModal();
    dialog.current?.focus(); // 不讓焦點落在「關閉」，空白鍵才能看答案
    return stopSpeaking;
  }, []);

  const { db, cards, progress, scheduler } = library;
  useStudyTime(db, 'review');
  const queue = buildQueue({ cards, progress, newLimit, reviewLimit, now, ...(only && { only }), ...(only && shuffle && { rank: (one) => order.get(one.id) ?? 1 }) });
  const back = returned === null ? undefined : cards.find(({ id }) => id === returned);
  if (back) queue.cards = [back, ...queue.cards.filter(({ id }) => id !== back.id)];
  const card = queue.cards[0];
  const before = card && progress.get(card.id);
  /** 翻開答案的時間，按鈕上的間隔從這時起算。評分一存檔進度就換了，不必等下面的狀態更新才蓋回答案。 */
  const revealedAt = revealed && revealed.cardId === card?.id && revealed.before === before ? revealed.at : null;
  const due = revealedAt && scheduler.preview(before, revealedAt);
  const mode = card ? modeFor({ card, progress: before, practice, words: cards.filter((one) => !one.pattern).length, memoryDays: scheduler.memoryDays }) : 'meaning';
  const asking = mode !== 'meaning' && !revealedAt;
  const { slider, keep } = useTurn(revealedAt !== null);
  const reveal = (input?: string) => {
    if (!card || revealedAt) return;
    const answered = mode !== 'meaning' && checkSpelling(input ?? '', card.word);
    feel(mode === 'meaning' ? 'flip' : answered ? 'right' : 'wrong');
    if (answered) void burst(dialog.current?.querySelector('footer')?.getBoundingClientRect());
    keep();
    setRevealed({ cardId: card.id, before, at: new Date(), ...(input !== undefined && { input }) });
  };
  const upcoming = queue.cards[1];
  useEffect(() => {
    // 句型卡的正面沒有單字可唸
    prepare([card, upcoming].flatMap((one) => (one && !one.pattern ? [one.word] : [])));
  }, [card?.id, upcoming?.id]);
  useEffect(() => {
    if (revealedAt && card?.example) prepare([card.example]);
  }, [revealedAt]);
  const choices = card && asking && mode === 'listening' ? choicesFor(card, cards) : [];
  /** 拼字或聽力答對了沒；看英文想中文時是 null。 */
  const right = card && revealedAt && mode !== 'meaning' ? checkSpelling(revealed?.input ?? '', card.word) : null;

  /** 存檔成功才換張；連點兩下只算一次。 */
  const save = async (work: () => Promise<Answered[]>, to: 'next' | 'previous') => {
    if (busy.current) return;
    busy.current = true;
    let latest = history;
    try {
      const fly = to === 'next' && toss(slider.current, to); // 存檔時畫面就會換成下一張，先複製
      const next = await work();
      if (fly) fly();
      latest = next;
      setHistory(next);
      if (to === 'next') setReturned(null);
      stopSpeaking();
      setFailed(false);
      setRevealed(null);
      setDirection(to);
      setNow(new Date());
    } catch (error) {
      console.error(error);
      setFailed(true);
    } finally {
      busy.current = false;
      const again = undoNext.current;
      undoNext.current = false;
      if (again && latest !== history) undo(latest); // 沒存成功就沒有東西要復原
    }
  };
  const rate = (rating: Rating) => {
    if (!card || busy.current) return;
    const button = dialog.current?.querySelector(`[data-rating="${rating}"]`)?.getBoundingClientRect();
    void save(async () => {
      const next = [...history, await answerCard(card.id, rating, mode, new Date())];
      // 存成功才慶祝；最後一張噴滿
      const last = queue.cards.length === 1;
      feel(rating === 1 ? 'wrong' : last ? 'done' : 'right');
      if (rating > 1) void burst(last ? undefined : button);
      return next;
    }, 'next');
  };
  function undo(from = history) {
    const last = from.at(-1);
    if (busy.current) undoNext.current = true;
    else if (last) {
      void save(async () => {
        await undoAnswer(last);
        setReturned(last.log.cardId);
        return from.slice(0, -1);
      }, 'previous');
    }
  }

  useKeys((event) => {
    if (isGo(event)) {
      event.preventDefault();
      if (!card) dialog.current?.close();
      else if (revealedAt) void rate(right === false ? 1 : 3);
      else if (!asking) reveal();
    } else if (revealedAt && /^[1-4]$/.test(event.key)) {
      void rate(Number(event.key) as Rating);
    } else if (asking && choices[Number(event.key) - 1]) {
      reveal(choices[Number(event.key) - 1]);
    } else if (event.key.toLowerCase() === 'z') {
      undo();
    } else if (card && !(asking && mode === 'spelling')) cardKey(event, card, revealedAt !== null);
  });

  const total = history.length + queue.cards.length;
  return (
    <dialog ref={dialog} tabindex={-1} class="viewer" aria-label={only ? '複習這一組' : '每日複習'} onClose={onClose}>
      <header>
        <span role="status">{card ? `還剩 ${queue.cards.length} 張` : '完成'}</span>
        <span>
          <button type="button" class="quiet" disabled={history.length === 0} onClick={() => undo()}>復原<kbd aria-hidden="true">Z</kbd></button>
          <button type="button" class="quiet" onClick={() => dialog.current?.close()}>關閉</button>
        </span>
      </header>
      <progress aria-label="今天的進度" value={history.length} max={Math.max(1, total)} />
      <div class="stage" onClick={(event) => !(event.target as Element).closest('button, textarea, input, details') && !asking && reveal()}>
        <div ref={slider} class="slider">
          {card && asking ? (
            mode === 'spelling'
              ? <Spelling key={`${card.id}-${history.length}`} card={card} onAnswer={reveal} />
              : <Listening key={`${card.id}-${history.length}`} card={card} choices={choices} onAnswer={reveal} />
          ) : card ? (
            <Face key={`${card.id}-${history.length}`} card={card} open={revealedAt !== null} from={direction} />
          ) : (
            <div class="face" data-open="true">
              <p class="headword finished"><span>{only ? '這一組做完了' : finishedTitle(queue.nextDueAt, now)}</span></p>
              <p class="meta">剛才評了 {history.length} 次</p>
              {queue.nextDueAt && <p class="meta">下一次：{formatNext(queue.nextDueAt, now)}</p>}
            </div>
          )}
        </div>
      </div>
      {right !== null && (
        <p class="result" aria-live="polite" data-right={right}>
          {right ? '答對了' : revealed?.input ? <>你{mode === 'spelling' ? '拼' : '選'}的是 <span lang="en">{revealed.input}</span></> : '記起來，等一下再考一次'}
        </p>
      )}
      {failed && <p class="failed" role="alert">這次評分沒有存下來。請再按一次；還是不行的話，檢查裝置的儲存空間。</p>}
      {!card && <NextUp library={library} />}
      {!card ? (
        <footer class="single"><button type="button" class="main" onClick={() => dialog.current?.close()}>{only ? '回到卡片' : '回到今日'}</button></footer>
      ) : due ? (
        <footer class="rate" data-feel="own">
          {RATINGS.map(({ rating, label }) => (
            <button key={rating} type="button" data-rating={rating} onClick={() => rate(rating)}>
              <span>{label}<kbd aria-hidden="true">{rating}</kbd></span>
              <small>{formatInterval(due[rating].getTime() - revealedAt!.getTime())}</small>
            </button>
          ))}
        </footer>
      ) : asking ? (
        <footer class={mode === 'spelling' ? 'pair' : 'single'} data-feel="own">
          <button type="button" onClick={() => reveal('')}>不知道</button>
          {mode === 'spelling' && <button type="submit" form={SPELLING_FORM} class="main">檢查<kbd aria-hidden="true">Enter</kbd></button>}
        </footer>
      ) : (
        <footer class="single" data-feel="own"><button type="button" class="main" onClick={() => reveal()}>看答案<kbd aria-hidden="true">Enter</kbd></button></footer>
      )}
    </dialog>
  );
}
