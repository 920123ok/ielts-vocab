/** 累計實際在學的時間（毫秒）。兩次操作隔太久時只算到 limit，放著不動的時間不計。 */
export class StudyClock {
  #last: number | null;

  constructor(
    readonly limit: number,
    now: number,
  ) {
    this.#last = now;
  }

  /** 有操作時呼叫，回傳距離上次操作的時間。 */
  tick(now: number): number {
    if (this.#last === null) return 0;
    const spent = Math.min(this.limit, Math.max(0, now - this.#last));
    this.#last = now;
    return spent;
  }

  pause(now: number): number {
    const spent = this.tick(now);
    this.#last = null;
    return spent;
  }

  resume(now: number): void {
    this.#last = now;
  }
}
