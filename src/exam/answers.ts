export type Section = 'reading' | 'listening';
export const SECTIONS: Record<Section, { name: string; minutes: number }> = {
  reading: { name: '閱讀', minutes: 60 },
  /** 電腦考播完後有 2 分鐘檢查。 */
  listening: { name: '聽力', minutes: 32 },
};
export const QUESTIONS = 40;

/** PDF 上的一塊字。y 由下往上。 */
export interface Word {
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
}
interface Cell {
  x: number;
  y: number;
  text: string;
}

/** 同一列、靠得近的字併成一格；隔得開的是另一欄。 */
function toCells(words: readonly Word[]): Cell[] {
  const rows: Word[][] = [];
  for (const word of words.filter(({ text }) => text.trim()).sort((a, b) => b.y - a.y || a.x - b.x)) {
    const row = rows.at(-1);
    if (row && Math.abs(row[0]!.y - word.y) < Math.max(3, word.height * 0.5)) row.push(word);
    else rows.push([word]);
  }
  return rows.flatMap((row) => {
    const cells: (Cell & { end: number })[] = [];
    for (const { x, y, width, height, text } of row.sort((a, b) => a.x - b.x)) {
      const last = cells.at(-1);
      if (last && x - last.end < Math.max(height, 8) * 0.8) {
        last.text += (x - last.end > 1 ? ' ' : '') + text;
        last.end = x + width;
      } else cells.push({ x, y, text, end: x + width });
    }
    return cells;
  });
}

const NUMBER = /^(\d{1,2})(?:\s*(?:&|and|-|–|,)\s*(\d{1,2}))?[.):]?(?:\s+(.+))?$/i;
const ANY_ORDER = /in (?:either|any) order/i;

/** 從解答頁讀出每題的答案。同一題號出現兩次時取前面的，讀錯的由使用者改。 */
export function parseKey(words: readonly Word[]): Map<number, string> {
  const key = new Map<number, string>();
  const cells = toCells(words);
  const used = new Set<Cell>();
  const numberOf = (cell: Cell) => {
    const match = NUMBER.exec(cell.text.trim());
    const first = Number(match?.[1]);
    return match && first >= 1 && first <= QUESTIONS ? { first, last: Number(match[2] ?? first), rest: match[3]?.trim() ?? '' } : null;
  };
  for (const cell of cells) {
    if (used.has(cell)) continue;
    const found = numberOf(cell);
    if (!found) continue;
    const { first, last } = found;
    let answer = found.rest;
    if (!answer) {
      const next = cells.find((other) => other !== cell && !used.has(other) && Math.abs(other.y - cell.y) < 5 && other.x > cell.x && other.x - cell.x < 160);
      if (!next) continue;
      used.add(next);
      answer = next.text.trim();
      if (last > first) cell.x = next.x; // 下面幾行答案和這一格對齊
    }
    if (last > first && last - first < 4) {
      const several = answer.replace(ANY_ORDER, '').split(/[,/&]|\s+/).filter(Boolean);
      // 答案寫在下面幾行
      for (const below of cells.filter((other) => other.y < cell.y && Math.abs(other.x - cell.x) < 12).sort((a, b) => b.y - a.y)) {
        if (several.length > last - first || numberOf(below)) break;
        used.add(below);
        several.push(below.text.trim());
      }
      for (let question = first; question <= last; question++) if (!key.has(question)) key.set(question, several.join(' / '));
    } else if (!key.has(first)) key.set(first, answer);
  }
  return key;
}

const SHORT: Record<string, string> = { t: 'true', f: 'false', ng: 'not given', y: 'yes', n: 'no' };
const plain = (text: string) =>
  text.toLowerCase().replace(/[‘’]/g, "'").replace(/(\d),(?=\d{3})/g, '$1').replace(/[-–]/g, ' ').replace(/[.,;]+$/, '').replace(/\s+/g, ' ').trim();

/** 解答裡用斜線隔開的都算對，每個括號裡的都可寫可不寫。T、NG 這種簡寫等於全寫。 */
function accepted(key: string): Set<string> {
  const all = new Set<string>();
  for (const option of key.split(/\s*\/\s*|\s+or\s+/i)) {
    let ways = [option];
    for (let count = 0; count < 4 && ways[0]!.includes('('); count++) ways = ways.flatMap((way) => [way.replace(/\(([^)]*)\)?/, ''), way.replace(/\(([^)]*)\)?/, '$1')]);
    for (const way of ways) all.add(plain(way));
  }
  all.delete('');
  for (const [short, full] of Object.entries(SHORT)) if (all.has(short)) all.add(full);
  return all;
}

const listed = (text: string) => text.split(/[,\s]+/).filter((word) => word && word !== 'and').sort().join(' ');

export function isRight(answer: string, key: string): boolean {
  const own = plain(answer);
  const good = accepted(key);
  if (own === '') return false;
  if (good.has(own) || (SHORT[own] !== undefined && good.has(SHORT[own]))) return true;
  // 解答用逗號列了好幾個詞，全部寫到就算對，順序不拘
  return [...good].some((way) => way.includes(',') && listed(way) === listed(own));
}

/** 每題對不對；沒有解答是 null。changed 是自己改判的。 */
export function mark(answers: readonly string[], key: readonly string[], changed: Readonly<Record<number, boolean>>): (boolean | null)[] {
  return key.map((good, index) => {
    if (changed[index] !== undefined) return changed[index];
    if (!good.trim()) return null;
    const answer = answers[index] ?? '';
    // 順序不拘的幾題解答相同，填一樣的只算一題
    for (let before = index - 1; before >= 0 && key[before] === good && accepted(good).size > 1; before--) if (plain(answers[before] ?? '') === plain(answer)) return false;
    return isRight(answer, good);
  });
}

/** 雅思官方公布的平均門檻，只有 5、6、7、8 分四個點，每份考卷會有一點出入。 */
const BANDS: Record<Section, [least: number, band: string][]> = {
  reading: [[35, '8 以上'], [30, '7'], [23, '6'], [15, '5'], [0, '5 以下']],
  listening: [[35, '8 以上'], [30, '7'], [23, '6'], [16, '5'], [0, '5 以下']],
};
export function bandFor(section: Section, score: number, total: number): string | null {
  return total === QUESTIONS ? BANDS[section].find(([least]) => score >= least)![1] : null;
}
