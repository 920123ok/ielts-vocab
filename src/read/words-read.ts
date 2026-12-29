/** 每分鐘超過 400 字當作滑過。英語母語者默讀平均約 238 字。 */
const MS_PER_WORD = 60_000 / 400;

const countWords = (text: string) => text.match(/\p{L}[\p{L}\p{M}’'‑-]*/gu)?.length ?? 0;

/** 這次閱讀讀了多少字：段落在畫面上停留夠久才算，同一段只算一次。 */
export class WordsRead {
  #shownAt = new Map<number, number>();
  #done = new Set<number>();
  #words: number[];

  constructor(texts: readonly string[]) {
    this.#words = texts.map(countWords);
  }

  show(block: number, now: number): void {
    if (!this.#shownAt.has(block)) this.#shownAt.set(block, now);
  }

  hide(block: number, now: number): number {
    const since = this.#shownAt.get(block);
    this.#shownAt.delete(block);
    const words = this.#words[block] ?? 0;
    if (since === undefined || this.#done.has(block) || now - since < words * MS_PER_WORD) return 0;
    this.#done.add(block);
    return words;
  }

  hideAll(now: number): number {
    return [...this.#shownAt.keys()].reduce((sum, block) => sum + this.hide(block, now), 0);
  }
}
