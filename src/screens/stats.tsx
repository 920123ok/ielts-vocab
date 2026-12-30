import { allDays } from '../sync/records';
import { useSync } from '../sync/sync';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useLibrary, type ReadyLibrary } from '../db/library';
import { useNow } from '../lib/now';
import { viewCard } from '../lib/viewer';
import { WordBook } from './word-book';
import type { ReviewLog } from '../study/schedule';
import {
  activityByDay, calendar, describeDay, formatDay, formatMinutes, lastDays, level, LONG_TERM_DAYS, longTermByDay, minutesOf, monthDay,
  readingSummary, retention, streak, sumMinutes, type Activity, type ActivityMap, type StudyDay,
} from '../study/stats';

/** 點或滑過圖上的一格，回傳那格的 data-day。 */
const dayAt = (event: Event) => (event.target as Element).closest<HTMLElement>('[data-day]')?.dataset.day;

function Heatmap({ activity, now }: { activity: ActivityMap; now: Date }) {
  const weeks = calendar(activity, now, 53);
  const [picked, setPicked] = useState<string>();
  const scroller = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    scroller.current!.scrollLeft = scroller.current!.scrollWidth;
  }, []);
  const pick = (event: Event) => setPicked((old) => dayAt(event) ?? old);
  const shown = weeks.flat().find((day) => day.day === picked) ?? weeks.at(-1)!.at(-1)!;

  return (
    <>
      <div class="heatmap">
        <div class="weekdays" aria-hidden="true"><span>一</span><span>三</span><span>五</span></div>
        <div ref={scroller} class="weeks" role="img" aria-label="過去一年每天的學習時間" onPointerOver={pick} onClick={pick}>
          {weeks.map((week, index) => {
            const month = week[0]!.day.slice(5, 7);
            const isNewMonth = index > 0 && month !== weeks[index - 1]![0]!.day.slice(5, 7);
            return (
              <div key={week[0]!.day} class="week">
                <small>{isNewMonth && `${Number(month)}月`}</small>
                {week.map((day) => <i key={day.day} data-day={day.day} data-level={level(day)} class={day === shown ? 'picked' : undefined} />)}
              </div>
            );
          })}
        </div>
      </div>
      <div class="scale" aria-hidden="true">
        <span>不到 10 分鐘</span>
        {[1, 2, 3, 4].map((step) => <i key={step} data-level={step} />)}
        <span>40 分鐘以上</span>
      </div>
      <p class="picked-day" role="status">{describeDay(shown)}</p>
    </>
  );
}

/** 比最大值大的整齊刻度。 */
const niceMax = (value: number) => [10, 20, 30, 40, 60, 80, 120, 180, 240, 360].find((step) => step >= value) ?? Math.ceil(value / 120) * 120;

function Columns({ days }: { days: Activity[] }) {
  const [picked, setPicked] = useState<string>();
  const pick = (event: Event) => setPicked((old) => dayAt(event) ?? old);
  const max = niceMax(Math.max(...days.map(minutesOf)));
  const shown = days.find((day) => day.day === picked) ?? days.at(-1)!;
  return (
    <>
      <p class="time-key"><span class="is-reading">閱讀</span><span class="is-review">複習</span><span class="is-practice">練習</span></p>
      <div class="columns" role="img" aria-label="最近 14 天每天閱讀、複習和練習的時間" onPointerOver={pick} onClick={pick}>
        <span class="tick" style={{ bottom: '100%' }}>{max} 分鐘</span>
        <span class="tick" style={{ bottom: '50%' }}>{max / 2}</span>
        {days.map((day) => (
          <div key={day.day} data-day={day.day} class={day === shown ? 'picked' : undefined}>
            <i class="is-practice" style={{ height: `${((day.practice ?? 0) / 60 / max) * 100}%` }} />
            <i class="is-review" style={{ height: `${(day.review / 60 / max) * 100}%` }} />
            <i class="is-reading" style={{ height: `${(day.reading / 60 / max) * 100}%` }} />
          </div>
        ))}
      </div>
      <div class="ends" aria-hidden="true"><span>{monthDay(days[0]!.day)}</span><span>今天</span></div>
      <p class="picked-day" role="status">{describeDay(shown)}</p>
    </>
  );
}

function LongTerm({ points }: { points: { day: string; count: number }[] }) {
  const [picked, setPicked] = useState(points.length - 1);
  const max = Math.max(1, ...points.map((point) => point.count));
  const x = (index: number) => (index / (points.length - 1)) * 100;
  const y = (count: number) => 100 - (count / max) * 100;
  const line = points.map((point, index) => `${x(index)},${y(point.count)}`).join(' ');
  const shown = points[Math.min(picked, points.length - 1)]!;
  const pick = (event: PointerEvent | MouseEvent) => {
    const box = (event.currentTarget as Element).getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    setPicked(Math.round(ratio * (points.length - 1)));
  };
  return (
    <>
      <div class="line" role="img" aria-label={`長期記憶的卡片，從 ${points[0]!.count} 張到 ${points.at(-1)!.count} 張`} onPointerMove={pick} onClick={pick}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polygon points={`0,100 ${line} 100,100`} />
          <polyline points={line} />
        </svg>
        <b style={{ left: `${x(points.indexOf(shown))}%`, top: `${y(shown.count)}%` }} />
      </div>
      <div class="ends" aria-hidden="true"><span>{monthDay(points[0]!.day)}</span><span>今天</span></div>
      <p class="picked-day" role="status">{monthDay(shown.day)}：{shown.count} 張</p>
    </>
  );
}

const rounded = (value: number) => Number(value.toFixed(1));

function Reading({ activity, now }: { activity: ActivityMap; now: Date }) {
  const current = readingSummary(activity, now, 30);
  const before = readingSummary(activity, now, 30, 30);
  if (current.words === 0) return <p class="gloss">到「讀寫」讀一篇文章，這裡會記下字數、查字次數和速度。</p>;
  return (
    <dl class="figures">
      <div>
        <dt>讀了</dt>
        <dd>{current.words.toLocaleString('en')} 字</dd>
        {before.words > 0 && <dd class="before">前 30 天 {before.words.toLocaleString('en')} 字</dd>}
      </div>
      {current.lookupsPer100 !== null && (
        <div>
          <dt>每 100 字查</dt>
          <dd>{rounded(current.lookupsPer100)} 次</dd>
          {before.lookupsPer100 !== null && <dd class="before">前 30 天 {rounded(before.lookupsPer100)} 次</dd>}
        </div>
      )}
      {current.wordsPerMinute !== null && (
        <div>
          <dt>每分鐘讀</dt>
          <dd>{current.wordsPerMinute} 字</dd>
          {before.wordsPerMinute !== null && <dd class="before">前 30 天 {before.wordsPerMinute} 字</dd>}
        </div>
      )}
    </dl>
  );
}

/** 到期複習次數太少時，比例起伏很大。 */
const FEW_REVIEWS = 20;

function Remembered({ logs, library, now }: { logs: ReviewLog[]; library: ReadyLibrary; now: Date }) {
  const [book, setBook] = useState(false);
  const { remembered, total } = retention(logs, now, 30);
  const points = useMemo(() => longTermByDay(logs, library.scheduler, now), [logs, library.scheduler]);
  const rate = total > 0 ? Math.round((remembered / total) * 100) : null;
  return (
    <>
      {rate === null ? (
        <p class="gloss">學過的卡到期複習後，這裡會顯示你記得幾成。</p>
      ) : (
        <>
          <p class="big">{rate}%</p>
          <div class="meter" aria-hidden="true"><i style={{ width: `${rate}%` }} /><b /></div>
          <p class="gloss">
            近 30 天到期的卡，記得 {remembered} 次，共 {total} 次。直線是目標 90%。
            {total < FEW_REVIEWS ? '次數還少，數字會跳得比較大。' : rate < 80 && '記得不到八成時，可以到「設定」調低每日新字。'}
          </p>
        </>
      )}
      {points.length > 1 && (
        <>
          <h3>長期記憶</h3>
          <p class="gloss">{LONG_TERM_DAYS} 天後還記得的卡</p>
          <LongTerm points={points} />
          <button type="button" class="second" onClick={() => setBook(true)}>我的字典</button>
          {book && <WordBook library={library} onClose={() => setBook(false)} />}
        </>
      )}
    </>
  );
}

function Forgotten({ library }: { library: ReadyLibrary }) {
  const lapses = (id: string) => library.progress.get(id)?.srs.lapses ?? 0;
  const cards = library.cards.filter((card) => lapses(card.id) >= 2).sort((a, b) => lapses(b.id) - lapses(a.id)).slice(0, 5);
  if (cards.length === 0) return null;
  return (
    <>
      <h2>最常忘的字</h2>
      <ul class="entries">
        {cards.map((card, index) => (
          <li key={card.id} class="entry">
            <button type="button" class="row" onClick={() => viewCard(cards, index)}>
              <span class="word" lang="en">{card.word}</span>
              <span class="gloss">{card.zh}，忘過 {lapses(card.id)} 次</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function Report({ library, days, logs }: { library: ReadyLibrary; days: StudyDay[]; logs: ReviewLog[] }) {
  const now = useNow();
  const activity = useMemo(() => activityByDay(days, logs), [days, logs]);
  const today = sumMinutes(activity, now, 1);
  const run = streak(activity, now);
  const week = sumMinutes(activity, now, 7);
  const before = sumMinutes(activity, now, 7, 7);
  const change = week - before;
  const fortnight = lastDays(activity, now, 14);
  const rows = lastDays(activity, now, 30).reverse().filter((day) => minutesOf(day) > 0 || day.reviews > 0);

  return (
    <>
      <p class="today-total">今天學了 <span class="marked">{formatMinutes(today)}</span></p>
      {activity.size === 0 ? (
        <p class="lead">讀一篇文章或複習幾張卡，這裡就會開始記錄。</p>
      ) : (
        <p class="lead">
          {run > 0 && `連續 ${run} 天，`}近 7 天 {formatMinutes(week)}
          {before > 0 && change !== 0 && `，比前 7 天${change > 0 ? '多' : '少'} ${formatMinutes(Math.abs(change))}`}
        </p>
      )}
      <section class="wide">
      <h2>每天學多久</h2>
      <Heatmap activity={activity} now={now} />
      {fortnight.some((day) => minutesOf(day) > 0) && (
        <>
          <h3>最近 14 天</h3>
          <Columns days={fortnight} />
        </>
      )}
      </section>
      <section>
      <h2>記得多少</h2>
      <Remembered logs={logs} library={library} now={now} />
      </section>
      <section>
      <h2>近 30 天的閱讀</h2>
      <Reading activity={activity} now={now} />
      </section>
      <Forgotten library={library} />
      {rows.length > 0 && (
        <details>
          <summary>每天的數字</summary>
          <table>
            <thead><tr><th>日期</th><th>閱讀</th><th>複習</th><th>字數</th><th>查字</th></tr></thead>
            <tbody>
              {rows.map((day) => (
                <tr key={day.day}>
                  <td>{formatDay(day.day)}</td>
                  <td>{Math.round(day.reading / 60)} 分</td>
                  <td>{day.reviews} 次</td>
                  <td>{day.words}</td>
                  <td>{day.lookups}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </>
  );
}

export function Stats() {
  const library = useLibrary();
  const db = library.status === 'ready' ? library.db : null;
  const { version } = useSync();
  const [data, setData] = useState<{ days: StudyDay[]; logs: ReviewLog[] } | 'error'>();
  useEffect(() => {
    if (!db) return;
    Promise.all([allDays(db), db.getAll('logs')]).then(
      ([days, logs]) => setData({ days, logs }),
      (error) => {
        console.error(error);
        setData('error');
      },
    );
  }, [db, version]);

  return (
    <div class="stats">
      <h1>統計</h1>
      {(library.status === 'error' || data === 'error') && (
        <p class="lead" role="alert">讀不到這台裝置上的資料。請關掉其他開著單字簿的視窗，再重新開啟；無痕模式可能無法儲存。</p>
      )}
      {library.status === 'ready' && data && data !== 'error' && <Report library={library} {...data} />}
    </div>
  );
}
