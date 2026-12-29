import { expect, it } from 'vitest';
import { DefaultScheduler } from 'ts-fsrs';
import { loadScheduler, type Progress, type Rating } from '../src/study/schedule';

const scheduler = await loadScheduler();
const T0 = new Date(2027, 0, 1, 9);
const days = (from: Date, to: Date) => (to.getTime() - from.getTime()) / 86_400_000;
const first = (rating: Rating) => scheduler.rate({ cardId: 'a', rating, mode: 'meaning', now: T0 });

it('四個評分的間隔由短到長', () => {
  const due = scheduler.preview(undefined, T0);
  expect(days(T0, due[1])).toBeLessThan(1 / 24);
  expect(due[1] < due[2] && due[2] < due[3] && due[3] < due[4]).toBe(true);
});

it('按鈕上預告的時間就是評分後的時間', () => {
  const due = scheduler.preview(undefined, T0);
  for (const rating of [1, 2, 3, 4] as const) expect(first(rating).progress.srs.dueAt).toEqual(due[rating]);
});

it('新卡第一次評分會記下學習日和紀錄', () => {
  const { progress, log } = first(3);
  expect(progress).toMatchObject({ cardId: 'a', introducedAt: T0, srs: { state: 'review', reps: 1 } });
  expect(log).toEqual({ id: `a:${T0.getTime()}`, cardId: 'a', at: T0, rating: 3, mode: 'meaning', stateBefore: 'new' });
});

it('連續記得，間隔越拉越長', () => {
  let progress = first(3).progress;
  let gap = days(T0, progress.srs.dueAt);
  for (let i = 0; i < 4; i++) {
    const now = progress.srs.dueAt;
    progress = scheduler.rate({ cardId: 'a', progress, rating: 3, mode: 'meaning', now }).progress;
    const next = days(now, progress.srs.dueAt);
    expect(next).toBeGreaterThan(gap);
    gap = next;
  }
});

it('複習時忘記，當天就會再出現，並記一次遺忘', () => {
  const learned = first(3).progress;
  const now = learned.srs.dueAt;
  const { progress, log } = scheduler.rate({ cardId: 'a', progress: learned, rating: 1, mode: 'spelling', now });
  expect(progress.srs).toMatchObject({ state: 'relearning', lapses: 1 });
  expect(days(now, progress.srs.dueAt)).toBeLessThan(1 / 24);
  expect(progress.introducedAt).toEqual(T0);
  expect(log).toMatchObject({ stateBefore: 'review', rating: 1, mode: 'spelling' });
});

it('評分不會改到傳進去的進度', () => {
  const { progress } = first(3);
  const copy = structuredClone(progress);
  scheduler.rate({ cardId: 'a', progress, rating: 1, mode: 'meaning', now: progress.srs.dueAt });
  expect(progress).toEqual(copy);
});

it('一路存檔再繼續，和 FSRS 套件連續計算的結果相同', async () => {
  const fsrs = await DefaultScheduler({ version: 'FSRS-7', desiredRetention: 0.9 });
  let expected = fsrs.newCard({ now: T0, cardId: 'a' });
  let progress: Progress | undefined;
  let now = T0;
  for (const rating of [1, 2, 3, 3, 1, 1, 3, 2, 4, 1, 4, 3] as const) {
    expected = fsrs.review({ card: expected, grade: rating, now }).card;
    progress = scheduler.rate({ cardId: 'a', progress, rating, mode: 'meaning', now }).progress;
    const { state, ...rest } = progress.srs;
    expect(expected).toMatchObject(rest);
    expect(state).toBe(['new', 'learning', 'review', 'relearning'][expected.state]);
    now = new Date(expected.dueAt.getTime() + 3_600_000);
  }
});

it('時間比上次複習還早時（裝置調過時鐘），當作剛複習完，不會出錯', () => {
  const { progress } = first(1);
  const earlier = new Date(T0.getTime() - 60_000);
  expect(scheduler.preview(progress, earlier)).toEqual(scheduler.preview(progress, T0));
  expect(scheduler.rate({ cardId: 'a', progress, rating: 3, mode: 'meaning', now: earlier }).progress.srs.lastReviewAt).toEqual(T0);
});
