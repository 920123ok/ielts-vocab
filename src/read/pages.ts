import type { Word } from '../exam/answers';

interface Row { y: number; height: number; text: string }

/** 一頁的字照原本順序併成一行一行。 */
function rowsOf(words: readonly Word[]): Row[] {
  const rows: (Row & { end: number })[] = [];
  for (const { x, y, width, height, text } of words) {
    const last = rows.at(-1);
    if (last && Math.abs(last.y - y) < height * 0.5 && x >= last.end - height) {
      last.text += `${x - last.end > height * 0.15 && !last.text.endsWith(' ') ? ' ' : ''}${text}`;
      last.end = x + width;
      last.height = Math.max(last.height, height);
    } else rows.push({ y, height, text, end: x + width });
  }
  return rows.map(({ y, height, text }) => ({ y, height, text: text.trim() })).filter(({ text }) => text);
}

const same = (text: string) => text.replace(/\d+/g, '#');

/** PDF 只記每個字的位置：行距變大就分段，每頁重複的頁首和頁碼拿掉，跨頁的段落接起來。 */
export function paragraphsOf(pages: readonly (readonly Word[])[]): string[][] {
  const all = pages.map(rowsOf);
  const seen = new Map<string, number>();
  for (const rows of all) for (const text of new Set([...rows.slice(0, 2), ...rows.slice(-2)].map((row) => same(row.text)))) seen.set(text, (seen.get(text) ?? 0) + 1);
  const repeated = (text: string) => /^\W*\d+\W*$/.test(text) || (seen.get(same(text)) ?? 0) >= Math.max(3, pages.length / 3);
  let open = false;
  let before: string[] | undefined;
  return all.map((rows) => {
    const out: string[] = [];
    let last: Row | undefined;
    for (const [index, row] of rows.entries()) {
      if ((index < 2 || index >= rows.length - 2) && repeated(row.text)) continue;
      const gap = last ? last.y - row.y : 0;
      const target = last ? out : open && before?.length && /^[\p{Ll}(]/u.test(row.text) ? before : null;
      // 往上跳是換到下一欄，句子沒講完就接著
      const joins = target && (last ? (gap < 0 ? !/[.!?:”"]$/.test(last.text) : gap < Math.max(row.height, last.height) * 1.75 && Math.abs(row.height - last.height) < last.height * 0.2) : true);
      if (target && joins) target[target.length - 1] = `${target.at(-1)}\n${row.text}`.replace(/(\p{Ll})[-‐]\n(\p{Ll})/u, '$1$2').replace('\n', ' ');
      else out.push(row.text);
      last = row;
    }
    open = !/[.!?:”"]$/.test(last?.text ?? '.');
    if (out.length) before = out;
    return out;
  });
}
