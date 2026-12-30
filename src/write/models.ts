import type { Topic } from '../types';
import fixes from '../data/essay-fixes.json';
import source from '../data/essay-models.txt?raw';

/** 範文裡可以學起來用的說法，有 zh 的才是。 */
export interface Piece { text: string; zh?: string }
export interface Paragraph {
  /** 這一段在做什麼。 */
  role: string;
  /** 自己寫的時候可以用的開頭。 */
  starter: string;
  pieces: Piece[];
}
export interface Model { id: string; task: 1 | 2; topic: Topic; pic: string; zh: string; prompt: string; paragraphs: Paragraph[] }
/** 英語學習者寫的作文，拿來改。score 是原資料的專家評分，滿分 5。 */
export interface Fix { id: string; topic: Topic; pic: string; zh: string; prompt: string; score: number; text: string }

const PHRASE = /\{\{([^|}]+)\|([^}]+)\}\}/g;
function piecesOf(line: string): Piece[] {
  const pieces: Piece[] = [];
  let from = 0;
  for (const match of line.matchAll(PHRASE)) {
    if (match.index > from) pieces.push({ text: line.slice(from, match.index) });
    pieces.push({ text: match[1]!, zh: match[2]! });
    from = match.index + match[0].length;
  }
  if (from < line.length) pieces.push({ text: line.slice(from) });
  return pieces;
}

export function parseModels(text: string): Model[] {
  return text.split(/^# /m).slice(1).map((part) => {
    const [head = '', ...sections] = part.trim().split(/\n@ /);
    const [first = '', ...prompt] = head.split('\n');
    const [id = '', task, topic, pic = '', zh = ''] = first.split('|').map((cell) => cell.trim());
    return {
      id, task: task === '1' ? 1 : 2, topic: topic as Topic, pic, zh, prompt: prompt.join('\n').trim(),
      paragraphs: sections.map((section) => {
        const [role = '', starter = '', line = ''] = section.split('\n');
        return { role, starter: starter.replace(/^> /, ''), pieces: piecesOf(line) };
      }),
    };
  });
}

export const MODELS = parseModels(source);
export const FIXES = fixes as Fix[];
export const starters = ({ paragraphs }: Model) => paragraphs.map(({ starter }) => starter).join('\n\n');

/** 每一格的選項：同一篇的其他說法拿來混，順序固定，重畫才不會跳動。 */
export function choicesFor(model: Model, answer: string): string[] {
  const all = model.paragraphs.flatMap(({ pieces }) => pieces.filter(({ zh }) => zh).map(({ text }) => text));
  const at = all.indexOf(answer);
  // 大小寫一樣的先拿來混，才不會一看大小寫就知道答案
  const capital = (text: string) => /^[A-Z]/.test(text);
  const rest = [...all.slice(at + 1), ...all.slice(0, at)];
  const picked = [...rest.filter((text) => capital(text) === capital(answer)), ...rest.filter((text) => capital(text) !== capital(answer))].slice(0, 3);
  picked.splice(at % (picked.length + 1), 0, answer);
  return picked;
}
