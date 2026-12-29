import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { DATES_AS_OF, PLACES, type Place } from '../data/exam-dates';
import { useNow } from '../lib/now';
import { setPrefs, usePrefs } from '../lib/prefs';
import { dayStart } from '../study/day';
import { isoDay, monthGrid, sessionsAt, windowOf } from '../study/sessions';

const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
const LINKS = [['IDP 查考位', 'https://ielts.idp.com/taiwan/test-dates'], ['英國文化協會', 'https://www.britishcouncil.org.tw/exam/ielts']] as const;
const label = (day: string) => {
  const [year, month, date] = day.split('-').map(Number);
  return `${month}/${date}（${WEEK[new Date(Date.UTC(year!, month! - 1, date)).getUTCDay()]}）`;
};

export function ExamCalendar({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { exam, examPlace } = usePrefs();
  const today = dayStart(useNow());
  const todayIso = isoDay(today.getFullYear(), today.getMonth() + 1, today.getDate());
  const [picked, setPicked] = useState(exam);
  // 考期資料從 2027 年 1 月開始
  const [first, setFirst] = useState(() => Math.max(2027 * 12, today.getFullYear() * 12 + today.getMonth()));
  useLayoutEffect(() => {
    dialog.current?.showModal();
    dialog.current?.focus();
  }, []);

  const sessions = useMemo(() => new Map(sessionsAt(examPlace).map((one) => [one.day, one])), [examPlace]);
  const chosen = sessions.get(picked);
  const span = chosen && windowOf(picked);
  const months = [0, 1, 2].map((more) => ({ year: Math.floor((first + more) / 12), month: ((first + more) % 12) + 1 }));
  const shown = [...sessions.values()].filter(({ day }) => months.some(({ year, month }) => day.startsWith(isoDay(year, month, 1).slice(0, 7))) && windowOf(day).closes >= todayIso);

  return (
    <dialog ref={dialog} tabindex={-1} class="calendar" aria-label="考試月曆" onClose={onClose}>
      <header>
        <h2>考試月曆</h2>
        <button type="button" class="quiet" onClick={() => dialog.current?.close()}>關閉</button>
      </header>
      <div class="calendar-body">
        <fieldset class="segmented" aria-label="考場">
          {(Object.keys(PLACES) as Place[]).map((place) => (
            <label key={place}>
              <input type="radio" name="place" class="hidden" checked={examPlace === place} onChange={() => setPrefs({ examPlace: place })} />
              {PLACES[place]}
            </label>
          ))}
        </fieldset>
        <div class="turn">
          <button type="button" class="quiet" onClick={() => setFirst(first - 1)}>上個月</button>
          <button type="button" class="quiet" onClick={() => setFirst(first + 1)}>下個月</button>
        </div>
        <div class="months">
          {months.map(({ year, month }) => (
            <section key={`${year}-${month}`} aria-label={`${year} 年 ${month} 月`}>
              <h3>{year} 年 {month} 月</h3>
              <div class="days">
                {WEEK.map((name) => <span key={name} class="weekday">{name}</span>)}
                {monthGrid(year, month).map((day, index) => {
                  if (!day) return <span key={index} />;
                  const session = sessions.get(day);
                  const closed = windowOf(day).closes < todayIso;
                  const mark = span && (day === span.closes ? 'closes' : day === span.exam ? 'exam' : day === span.result ? 'result' : day > span.closes && day < span.result ? 'between' : undefined);
                  const props = { 'data-mark': mark, 'data-today': day === todayIso || undefined };
                  const number = Number(day.slice(8));
                  return session && !closed ? (
                    <button key={day} type="button" {...props} data-sure={session.sure} aria-pressed={day === picked} aria-label={`${label(day)}有考試${session.sure ? '' : '，待確認'}`} onClick={() => setPicked(day)}>{number}</button>
                  ) : (
                    <span key={day} {...props}>{number}</span>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
        <p class="legend"><span data-sure="true" />有考試<span data-sure="false" />待確認，只有一份資料列出</p>

        <table>
          <caption>還能報名的場次</caption>
          <thead><tr><th>最晚報名</th><th>考試</th><th>出成績</th></tr></thead>
          <tbody>
            {shown.map(({ day, sure }) => {
              const { closes, result } = windowOf(day);
              return (
                <tr key={day} aria-selected={day === picked} onClick={() => setPicked(day)}>
                  <td>{label(closes)}</td><td>{label(day)}{!sure && <small>待確認</small>}</td><td>{label(result)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {shown.length === 0 && <p class="gloss">這三個月還沒有公布的場次。</p>}
        <p class="gloss">
          日期整理自 TKB 和洋碩美語，更新到 {DATES_AS_OF}。截止以考前 3 天、出成績以考後 2 天估計，額滿會提早截止，報名前請查官網：
          {LINKS.map(([name, href]) => <> <a key={href} href={href} target="_blank" rel="noreferrer">{name}</a></>)}
        </p>
      </div>
      {span && (
        <footer>
          <p role="status"><strong>{label(picked)}</strong>　{PLACES[examPlace]}<span>最晚 {label(span.closes)}報名{!chosen.sure && '，日期待確認'}</span></p>
          <button type="button" disabled={exam === picked} onClick={() => setPrefs({ exam: picked })}>{exam === picked ? '已設為考試日' : '設為考試日'}</button>
        </footer>
      )}
    </dialog>
  );
}
