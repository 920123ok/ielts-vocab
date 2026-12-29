import { DefaultScheduler, type Grade } from 'ts-fsrs';

export type Rating = 1 | 2 | 3 | 4;
export type Mode = 'meaning' | 'spelling' | 'listening';
export type StudyState = 'new' | 'learning' | 'review' | 'relearning';

/** 一張卡的排程資料，三種練習共用。沒有這筆資料的卡就是新卡。 */
export interface Progress {
  cardId: string;
  introducedAt: Date;
  srs: {
    state: Exclude<StudyState, 'new'>;
    dueAt: Date;
    lastReviewAt: Date;
    stability: number;
    stabilityFast: number;
    difficulty: number;
    reps: number;
    lapses: number;
    scheduledDays: number;
    learningStep: number;
  };
}

export interface ReviewLog {
  id: string;
  cardId: string;
  at: Date;
  rating: Rating;
  mode: Mode;
  /** 評分前的狀態，計算保留率時只看 review。 */
  stateBefore: StudyState;
}

export interface Answer {
  cardId: string;
  progress?: Progress;
  rating: Rating;
  mode: Mode;
  now: Date;
}

export interface Scheduler {
  /** 四個評分各自的下次複習時間。 */
  preview(progress: Progress | undefined, now: Date): Record<Rating, Date>;
  rate(answer: Answer): { progress: Progress; log: ReviewLog };
  /** 從上次複習起，撐幾天記得的機率才會降到九成。 */
  memoryDays(progress: Progress): number;
  /** 現在還記得的機率，0 到 1。 */
  recall(progress: Progress, now: Date): number;
}

/** 裝置時鐘往回調時，把時間當作剛複習完；套件不接受負的天數。 */
const notBefore = (now: Date, progress: Progress | undefined) => (progress && now < progress.srs.lastReviewAt ? progress.srs.lastReviewAt : now);

const STATES = ['new', 'learning', 'review', 'relearning'] as const;

export async function loadScheduler(): Promise<Scheduler> {
  const fsrs = await DefaultScheduler({ version: 'FSRS-7', desiredRetention: 0.9 });

  const toFsrs = (progress: Progress | undefined, now: Date) => {
    if (!progress) return fsrs.newCard({ now });
    const { state, ...rest } = progress.srs;
    return {
      ...fsrs.newCard({ now }),
      ...rest,
      cardId: progress.cardId,
      state: STATES.indexOf(state) as 1 | 2 | 3,
      // 套件把重新學習也標成 learning
      scheduleStatus: state === 'review' ? ('review' as const) : ('learning' as const),
    };
  };

  return {
    memoryDays: ({ srs: { stability, stabilityFast, difficulty } }) => fsrs.model.nextInterval({ stability, stabilityFast, difficulty }, 0.9),
    recall: ({ srs: { stability, stabilityFast, difficulty, lastReviewAt } }, now) =>
      fsrs.model.forgettingCurve({ stability, stabilityFast, difficulty }, Math.max(0, now.getTime() - lastReviewAt.getTime()) / 86_400_000),
    preview(progress, at) {
      const now = notBefore(at, progress);
      const due = {} as Record<Rating, Date>;
      for (const { grade, card } of fsrs.preview({ card: toFsrs(progress, now), now })) due[grade as Rating] = card.dueAt;
      return due;
    },
    rate({ cardId, progress, rating, mode, now: at }) {
      const now = notBefore(at, progress);
      const { card } = fsrs.review({ card: toFsrs(progress, now), grade: rating as Grade, now });
      return {
        progress: {
          cardId,
          introducedAt: progress?.introducedAt ?? now,
          srs: {
            state: STATES[card.state] as Progress['srs']['state'],
            dueAt: card.dueAt,
            lastReviewAt: now,
            stability: card.stability,
            stabilityFast: card.stabilityFast,
            difficulty: card.difficulty,
            reps: card.reps,
            lapses: card.lapses,
            scheduledDays: card.scheduledDays,
            learningStep: card.learningStep,
          },
        },
        log: { id: `${cardId}:${now.getTime()}`, cardId, at: now, rating, mode, stateBefore: progress?.srs.state ?? 'new' },
      };
    },
  };
}
