/** 聽寫出來的一個字：[字, 開始, 結束]。 */
export type Heard = [word: string, at: number, end: number | null];
export type Row = [at: number, end: number, text: string];

const bare = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const round = (value: number) => Math.round(value * 100) / 100;
/** 對上的字少於這個比例，表示這句沒有唸出來，例如圖說和編者的話。 */
const SPOKEN = 0.5;

/** 官方稿子每個字對到聽寫的第幾個字；沒唸到是 -1。用最長共同子序列，聽錯幾個字也不會整段偏掉。 */
function match(official: readonly string[], heard: readonly string[]): number[] {
  const width = heard.length + 1;
  const best = new Uint16Array((official.length + 1) * width);
  for (let a = official.length - 1; a >= 0; a--) {
    for (let b = heard.length - 1; b >= 0; b--) {
      best[a * width + b] = official[a] === heard[b] ? best[(a + 1) * width + b + 1]! + 1 : Math.max(best[(a + 1) * width + b]!, best[a * width + b + 1]!);
    }
  }
  const places = official.map(() => -1);
  for (let a = 0, b = 0; a < official.length && b < heard.length; ) {
    if (official[a] === heard[b]) places[a++] = b++;
    else if (best[(a + 1) * width + b]! >= best[a * width + b + 1]!) a++;
    else b++;
  }
  return places;
}

/** VOA 慢速播報，一個字大約這麼久。 */
const PACE = 0.5;

export function align(sentences: readonly string[], heard: readonly Heard[]): { rows: Row[]; covered: number } {
  const list = heard.filter(([, at]) => Number.isFinite(at)).map(([word, at, end]) => ({ word: bare(word), at, end: Number.isFinite(end) ? end! : at + 0.4 })).filter(({ word }) => word);
  const split = sentences.map((text) => text.split(/\s+/).map(bare).filter(Boolean));
  const words = split.flat();
  const places = match(words, list.map(({ word }) => word));
  let from = 0;
  const found = split.map((own): { at: number; end: number } | null => {
    // the、a 這種字容易對到很遠的地方，只留位置和大家一致的
    const pairs = own.flatMap((_, index) => { const place = places[from + index]!; return place < 0 ? [] : [{ index, place, shift: place - index }]; });
    from += own.length;
    const shift = pairs.map((pair) => pair.shift).sort((a, b) => a - b)[Math.floor(pairs.length / 2)] ?? 0;
    const near = pairs.filter((pair) => Math.abs(pair.shift - shift) <= 4);
    const apart = (a: number, b: number) => list[near[b]!.place]!.at - list[near[a]!.place]!.end > 1.5 + (near[b]!.index - near[a]!.index);
    while (near.length > 1 && apart(0, 1)) near.shift();
    while (near.length > 1 && apart(near.length - 2, near.length - 1)) near.pop();
    if (own.length === 0 || near.length / own.length < SPOKEN) return null;
    // 句首句尾聽錯時，照前後的字往外推
    const first = list[Math.max(0, near[0]!.place - near[0]!.index)]!;
    const last = list[Math.min(list.length - 1, near.at(-1)!.place + own.length - 1 - near.at(-1)!.index)]!;
    return { at: Math.max(0, first.at - 0.1), end: last.end + 0.15 };
  });
  // 前後兩句中間空著一段時間，就是聽寫漏掉了，照字數分給中間的句子；沒有空檔的是沒唸出來的圖說
  for (let index = 1; index < found.length; index++) {
    const before = found[index - 1];
    if (found[index] || !before) continue;
    let next = index;
    while (next < found.length && !found[next]) next++;
    const after = found[next];
    if (!after) break;
    let lost = Array.from({ length: next - index }, (_, offset) => index + offset).filter((one) => split[one]!.length > 0);
    const room = after.at - before.end;
    const size = () => lost.reduce((total, one) => total + split[one]!.length, 0);
    // 小標題通常不唸
    if (room < size() * PACE * 0.6) lost = lost.filter((one) => /[.!?:”"]$/.test(sentences[one]!));
    if (lost.length && room >= size() * PACE * 0.6) {
      const each = room / size();
      let at = before.end;
      for (const one of lost) { found[one] = { at, end: at + split[one]!.length * each }; at = found[one].end; }
    }
    index = next;
  }
  const rows: Row[] = [];
  let spoken = 0;
  for (const [index, place] of found.entries()) {
    if (!place) continue;
    const at = Math.max(rows.at(-1)?.[1] ?? 0, place.at);
    if (place.end <= at + 0.2) continue;
    rows.push([round(at), round(place.end), sentences[index]!]);
    spoken += split[index]!.length;
  }
  return { rows, covered: words.length ? spoken / words.length : 0 };
}
