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
  /** 錯的選項在錄音裡提到的地方；官方的錯誤選項都聽得到。 */
  echoes?: string[];
  /** 填空：錄音裡在答案附近出現、容易寫錯的同類字。 */
  traps?: string[];
}
/** 一格：文字，或文字裡挖一個空。 */
export interface Cell {
  text: string;
  question?: Question;
}
/** 一行：小標、提示或有空格的句子；表格一行有好幾格。 */
export interface Row {
  head?: true;
  cells: Cell[];
}
/** 跟官方樣題同名的題型：筆記、表單、表格、完成句子、簡答、流程圖、單選、選兩個、配對、地圖。 */
const FILL = ['gap', 'form', 'table', 'sentence', 'short', 'flow'] as const;
export interface Group {
  kind: (typeof FILL)[number] | 'pick' | 'two' | 'match' | 'map';
  title: string;
  /** 表格的欄名。 */
  heads: string[];
  options: string[];
  /** 地圖的名字。 */
  map?: string;
  rows: Row[];
  questions: Question[];
}
/** 存在素材裡的作答。 */
export interface QuizAnswers {
  answers: string[];
  done: boolean;
  /** 最後一次改動的時間。 */
  at?: number;
}

const GAP = /^(.*)\[(.+?) @ (.+?)\](.*)$/;
function toCell(raw: string): Cell {
  const text = raw.trim();
  const found = GAP.exec(text);
  if (!found) return { text };
  const [, before, key, hook, after] = found;
  const [at, traps] = hook!.split(' ~ ') as [string, string?];
  return { text, question: { text: before!, key: key!, at, after: after!, ...(traps && { traps: traps.split(', ') }) } };
}
function open(row: string): Group {
  const [kind, ...rest] = row.slice(2).split(' | ') as [Group['kind'], ...string[]];
  const base = { kind, title: '', heads: [], options: [], rows: [], questions: [] };
  if (kind === 'map') return { ...base, map: rest[0]!, options: rest.slice(1) };
  if (kind === 'match') return { ...base, options: rest };
  const [title = '', ...more] = rest;
  return { ...base, title, [kind === 'table' ? 'heads' : 'options']: more };
}

/**
 * 一段一個「# 代號」，底下每組題目用「= 題型」開頭。
 * 填空：「+ 小標」「. 提示」「前面 [答案/別種寫法 @ 錄音裡的幾個字 ~ 陷阱, 陷阱] 後面」；表格用 | 分格。
 */
export function parseQuiz(text: string): Map<string, Group[]> {
  const all = new Map<string, Group[]>();
  for (const part of text.split(/^# /m).slice(1)) {
    const [id, ...rows] = part.trim().split('\n');
    const groups: Group[] = [];
    for (const row of rows.filter(Boolean)) {
      if (row.startsWith('= ')) {
        groups.push(open(row));
        continue;
      }
      const group = groups.at(-1)!;
      if ((FILL as readonly string[]).includes(group.kind)) {
        const cells = group.kind === 'table' ? row.split(' | ').map(toCell) : [toCell(row.replace(/^[+.] /, ''))];
        group.rows.push({ ...(row.startsWith('+ ') && { head: true }), cells });
        group.questions.push(...cells.flatMap(({ question }) => question ?? []));
      } else if (group.kind === 'two') {
        const [, key, at] = /^(.*) @ (.+)$/.exec(row)!;
        group.questions.push({ text: group.title, key: key!, at: at!, options: group.options });
      } else if (group.kind === 'match' || group.kind === 'map') {
        const [, item, key, at] = /^(.*) > (.+?) @ (.+)$/.exec(row)!;
        group.questions.push({ text: item!, key: key!, at: at!, options: group.options });
      } else if (row.startsWith('? ')) {
        const [, item, at] = /^\? (.*) @ (.+)$/.exec(row)!;
        group.questions.push({ text: item!, key: '', at: at!, options: [] });
      } else {
        const question = group.questions.at(-1)!;
        const [option, echo] = row.slice(2).split(' @ ') as [string, string?];
        question.options!.push(option);
        if (row.startsWith('* ')) question.key = option;
        else if (echo) (question.echoes ??= []).push(echo);
      }
    }
    all.set(id!.trim(), groups);
  }
  return all;
}

/** 照這組答案算出作答說明裡的字數限制，寫法跟考卷一樣。 */
export function limitOf(questions: readonly Question[]): string {
  const keys = questions.map((question) => shownKey(question).split(/\s+/));
  const words = Math.max(...keys.map((key) => key.filter((word) => !/\d/.test(word)).length));
  const number = keys.flat().some((word) => /\d/.test(word));
  if (words === 0) return 'A NUMBER';
  return `${words === 1 ? 'ONE WORD' : 'NO MORE THAN TWO WORDS'}${number ? ' AND/OR A NUMBER' : words === 1 ? ' ONLY' : ''}`;
}

/** 選兩個：點一下選、再點取消，選滿了就不再加。選對的放回自己那一題，順序不影響分數。 */
export function toggle(keys: readonly string[], chosen: readonly string[], option: string): string[] {
  const now = chosen.filter(Boolean);
  const next = now.includes(option) ? now.filter((one) => one !== option) : now.length < keys.length ? [...now, option] : now;
  const rest = next.filter((one) => !keys.includes(one));
  return keys.map((key) => (next.includes(key) ? key : rest.shift() ?? ''));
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
