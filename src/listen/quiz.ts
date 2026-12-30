import source from '../data/listen-quiz.txt?raw';
import { isRight } from '../exam/answers';
import type { Line } from './transcript';

/** 一題。at 是答案那一句裡的幾個字，用來找回那一句。 */
export interface Question {
  key: string;
  at: string;
  /** 填空時是空格前後的字；其他題型是題目。 */
  text: string;
  after?: string;
  options?: string[];
}
export interface Group {
  kind: 'gap' | 'pick' | 'match';
  title: string;
  options: string[];
  questions: Question[];
}
/** 存在素材裡的作答。 */
export interface QuizAnswers {
  answers: string[];
  done: boolean;
}

export function parseQuiz(text: string): Map<string, Group[]> {
  const all = new Map<string, Group[]>();
  for (const part of text.split(/^# /m).slice(1)) {
    const [id, ...rows] = part.trim().split('\n');
    const groups: Group[] = [];
    for (const row of rows.filter(Boolean)) {
      const group = groups.at(-1);
      if (row.startsWith('= ')) {
        const [kind, ...rest] = row.slice(2).split(' | ');
        groups.push({ kind: kind as Group['kind'], title: kind === 'gap' ? rest[0]! : '', options: kind === 'match' ? rest : [], questions: [] });
      } else if (group?.kind === 'gap') {
        const [, before, key, at, after] = /^(.*)\[(.+?) @ (.+?)\](.*)$/.exec(row)!;
        group.questions.push({ text: before!, key: key!, at: at!, after: after! });
      } else if (group?.kind === 'match') {
        const [, item, key, at] = /^(.*) > (.+?) @ (.+)$/.exec(row)!;
        group.questions.push({ text: item!, key: key!, at: at!, options: group.options });
      } else if (row.startsWith('? ')) {
        const [, item, at] = /^\? (.*) @ (.+)$/.exec(row)!;
        group!.questions.push({ text: item!, key: '', at: at!, options: [] });
      } else {
        const question = group!.questions.at(-1)!;
        question.options!.push(row.slice(2));
        if (row.startsWith('* ')) question.key = row.slice(2);
      }
    }
    all.set(id!.trim(), groups);
  }
  return all;
}

export const QUIZZES = parseQuiz(source);
export const questionsOf = (groups: readonly Group[]) => groups.flatMap(({ questions }) => questions);
export const right = ({ key, options }: Question, answer = '') => (options ? answer === key : isRight(answer, key));
export const scoreOf = (groups: readonly Group[], answers: readonly string[]) => questionsOf(groups).filter((question, index) => right(question, answers[index])).length;
/** 解答寫了好幾種寫法時，給人看第一種。 */
export const shownKey = ({ key, options }: Question) => (options ? key : key.split('/')[0]!);
const same = (text: string) => text.toLowerCase().replace(/’/g, "'");
/** 答案在第幾句；找不到是 -1。 */
export const lineOf = ({ at }: Question, lines: readonly Line[]) => lines.findIndex(({ text }) => same(text).includes(same(at)));
