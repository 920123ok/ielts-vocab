import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { answerCard, undoAnswer, type Answered, type ReadyLibrary } from '../db/library';
import { cardKey, isGo, useKeys } from '../lib/keys';
import { usePrefs } from '../lib/prefs';
import { toss } from '../lib/toss';
import { stopSpeaking } from '../speech/speak';
import { finishedTitle, formatInterval, formatNext } from '../study/interval';
import { buildQueue } from '../study/queue';
import type { Progress, Rating } from '../study/schedule';
import { useStudyTime } from '../study/use-study-time';
import { Face } from './face';

const RATINGS: { rating: Rating; label: string }[] = [
  { rating: 1, label: '重來' },
  { rating: 2, label: '困難' },
  { rating: 3, label: '記得' },
  { rating: 4, label: '簡單' },
];

export function Review({ library, only, onClose }: { library: ReadyLibrary; only?: ReadonlySet<string>; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { newLimit } = usePrefs();
  const [now, setNow] = useState(() => new Date());
  const [revealed, setRevealed] = useState<{ cardId: string; before: Progress | undefined; at: Date } | null>(null);
  const [history, setHistory] = useState<Answered[]>([]);
  const [direction, setDirection] = useState<'next' | 'previous' | null>(null);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);

  useLayoutEffect(() => {
    dialog.current?.showModal();
    dialog.current?.focus(); // 不讓焦點落在「關閉」，空白鍵才能看答案
    return stopSpeaking;
  }, []);

  const { db, cards, progress, scheduler } = library;
  useStudyTime(db, 'review');
  const queue = buildQueue({ cards, progress, newLimit, now, ...(only && { only }) });
  const card = queue.cards[0];
  const before = card && progress.get(card.id);
  /** 翻開答案的時間，按鈕上的間隔從這時起算。評分一存檔進度就換了，不必等下面的狀態更新才蓋回答案。 */
  const revealedAt = revealed && revealed.cardId === card?.id && revealed.before === before ? revealed.at : null;
  const due = revealedAt && scheduler.preview(before, revealedAt);
  const reveal = () => card && !revealedAt && setRevealed({ cardId: card.id, before, at: new Date() });

  /** 存檔成功才換張；連點兩下只算一次。 */
  const save = async (work: () => Promise<Answered[]>, to: 'next' | 'previous') => {
    if (busy.current) return;
    busy.current = true;
    try {
      const fly = to === 'next' && toss(dialog.current?.querySelector<HTMLElement>('.slider'), to); // 存檔時畫面就會換成下一張，先複製
      const next = await work();
      if (fly) fly();
      setHistory(next);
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
    }
  };
  const rate = (rating: Rating) =>
    card && save(async () => [...history, await answerCard(card.id, rating, 'meaning', new Date())], 'next');
  const undo = () =>
    save(async () => {
      await undoAnswer(history.at(-1)!);
      return history.slice(0, -1);
    }, 'previous');

  useKeys((event) => {
    if (isGo(event)) {
      event.preventDefault();
      if (!card) dialog.current?.close();
      else if (revealedAt) void rate(3);
      else reveal();
    } else if (revealedAt && /^[1-4]$/.test(event.key)) {
      void rate(Number(event.key) as Rating);
    } else if (event.key.toLowerCase() === 'z') {
      if (history.length > 0) void undo();
    } else if (card) cardKey(event, card, revealedAt !== null);
  });

  const total = history.length + queue.cards.length;
  return (
    <dialog ref={dialog} tabindex={-1} class="viewer" aria-label={only ? '複習這一組' : '每日複習'} onClose={onClose}>
      <header>
        <span role="status">{card ? `還剩 ${queue.cards.length} 張` : '完成'}</span>
        <span>
          <button type="button" class="quiet" disabled={history.length === 0} onClick={undo}>復原<kbd aria-hidden="true">Z</kbd></button>
          <button type="button" class="quiet" onClick={() => dialog.current?.close()}>關閉</button>
        </span>
      </header>
      <progress aria-label="今天的進度" value={history.length} max={Math.max(1, total)} />
      <div class="stage" onClick={(event) => !(event.target as Element).closest('button, textarea') && reveal()}>
        <div class="slider">
          {card ? (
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
      {failed && <p class="failed" role="alert">這次評分沒有存下來。請再按一次；還是不行的話，檢查裝置的儲存空間。</p>}
      {!card ? (
        <footer class="single"><button type="button" class="main" onClick={() => dialog.current?.close()}>{only ? '回到卡片' : '回到今日'}</button></footer>
      ) : due ? (
        <footer class="rate">
          {RATINGS.map(({ rating, label }) => (
            <button key={rating} type="button" data-rating={rating} onClick={() => rate(rating)}>
              <span>{label}<kbd aria-hidden="true">{rating}</kbd></span>
              <small>{formatInterval(due[rating].getTime() - revealedAt!.getTime())}</small>
            </button>
          ))}
        </footer>
      ) : (
        <footer class="single"><button type="button" class="main" onClick={reveal}>看答案<kbd aria-hidden="true">Enter</kbd></button></footer>
      )}
    </dialog>
  );
}
