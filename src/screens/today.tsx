import { useState } from 'preact/hooks';
import { isGo, useKeys } from '../lib/keys';
import { useLibrary } from '../db/library';
import { useInstall } from '../lib/install';
import { useNow } from '../lib/now';
import { planExam } from '../study/exam';
import { setPrefs, usePrefs } from '../lib/prefs';
import { finishedTitle, formatNext } from '../study/interval';
import { buildQueue } from '../study/queue';
import { NextUp } from './next-up';
import { CalendarButton } from './calendar-button';
import { Review } from './review';
import { SyncNudge } from './sync';

const PREVIEW = 24;

export function Today() {
  const library = useLibrary();
  const { newLimit, reviewLimit, exam } = usePrefs();
  const { canInstall, install } = useInstall();
  const now = useNow();
  const [reviewing, setReviewing] = useState(false);
  useKeys((event) => {
    if (!isGo(event) || event.target instanceof HTMLAnchorElement || document.querySelector('dialog[open]')) return;
    if (library.status !== 'ready' || buildQueue({ cards: library.cards, progress: library.progress, newLimit, reviewLimit, now }).cards.length === 0) return;
    event.preventDefault();
    setReviewing(true);
  });

  if (library.status === 'loading') return <h1 class="hidden">今日</h1>;
  if (library.status !== 'ready') {
    return (
      <>
        <h1>今日</h1>
        <p class="lead" role="alert">讀不到這台裝置上的資料。請關掉其他開著單字簿的視窗，再重新開啟；無痕模式可能無法儲存。</p>
      </>
    );
  }

  const plan = planExam(exam, now, library.cards.filter(({ id }) => !library.progress.has(id)).length);
  const { cards, reviews, fresh, waiting, nextDueAt } = buildQueue({ cards: library.cards, progress: library.progress, newLimit, reviewLimit, now });
  const parts = [reviews > 0 && `${reviews} 張複習`, fresh > 0 && `${fresh} 個新字`].filter(Boolean);

  return (
    <div class="today">
      <div class="issue">
        {cards.length > 0 ? (
          <>
            <h1>今天有 <span class="marked">{cards.length} 張卡</span></h1>
            <p class="lead">{parts.join('，')}</p>
            {waiting > 0 && <p class="gloss">積了 {waiting + reviews} 張，今天先做比較簡單的，剩下 {waiting} 張之後幾天再做。追上以前先不加新字。</p>}
            <p class="contents" lang="en">
              {cards.slice(0, PREVIEW).map((card) => <span key={card.id}>{card.word}</span>)}
            </p>
            {cards.length > PREVIEW && <p class="gloss">還有 {cards.length - PREVIEW} 張</p>}
          </>
        ) : (
          <>
            <h1><span class="marked">{finishedTitle(nextDueAt, now)}</span></h1>
            <p class="lead">{nextDueAt ? `下一次：${formatNext(nextDueAt, now)}` : '目前沒有排定的複習。可以到「設定」調高每日新字。'}</p>
          </>
        )}
      </div>
      <SyncNudge />
      {cards.length === 0 && !reviewing && <NextUp library={library} />}
      {plan && (
        <div class="exam">
          <p>{plan.days === 0 ? '今天考試，加油！' : <>距離考試 <strong>{plan.days}</strong> 天</>}</p>
          {plan.days > 0 && plan.perDay > newLimit && (
            <>
              <p class="gloss">每天要學 {plan.perDay} 個新字才學得完，現在的上限是 {newLimit} 個。</p>
              <button type="button" class="quiet" onClick={() => setPrefs({ newLimit: plan.perDay })}>改成每天 {plan.perDay} 個</button>
            </>
          )}
          <CalendarButton />
        </div>
      )}
      {cards.length > 0 && <button type="button" class="start" onClick={() => setReviewing(true)}>開始複習<kbd aria-hidden="true">Enter</kbd></button>}
      {canInstall && <button type="button" class="quiet" onClick={install}>把單字簿安裝到這台裝置</button>}
      {reviewing && <Review library={library} onClose={() => setReviewing(false)} />}
    </div>
  );
}
