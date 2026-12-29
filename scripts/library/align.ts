import type { Block } from '../../src/read/epub.ts';

/** 一組配對：用掉幾段英文、幾段中文。 */
const MOVES = [[1, 1], [1, 2], [2, 1], [1, 0], [0, 1]] as const;
/** 兩段併一段、漏一段都要多付一點代價，能一對一就一對一。 */
const PENALTY = { '1,1': 0, '1,2': 0.6, '2,1': 0.6, '1,0': 1.2, '0,1': 1.2 } as Record<string, number>;

const size = (blocks: readonly Block[]) => blocks.reduce((sum, block) => sum + block.text.length, 0);

/**
 * 把譯文一段一段配到原文上，依長度比例找出代價最小的配法。
 * 配不起來（多半不是同一篇的翻譯）回傳 null。
 */
export function align(en: readonly Block[], zh: readonly Block[]): Block[] | null {
  const ratio = size(zh) / size(en);
  const best: { cost: number; from: readonly [number, number] }[][] = [[{ cost: 0, from: [0, 0] }]];
  for (let i = 0; i <= en.length; i++) {
    best[i] ??= [];
    for (let j = 0; j <= zh.length; j++) {
      if (i + j === 0) continue;
      let choice = { cost: Infinity, from: [0, 0] as readonly [number, number] };
      for (const [a, b] of MOVES) {
        const before = best[i - a]?.[j - b];
        if (!before) continue;
        const left = en.slice(i - a, i);
        const right = zh.slice(j - b, j);
        if (new Set([...left, ...right].map((block) => block.kind)).size > 1) continue;
        // 標題都很短，長度比沒有參考價值
        const gap = a && b && left[0]!.kind === 'text' ? Math.abs(Math.log((size(right) + 4) / (size(left) * ratio + 4))) : 0;
        const cost = before.cost + PENALTY[`${a},${b}`]! + gap;
        if (cost < choice.cost) choice = { cost, from: [a, b] };
      }
      best[i]![j] = choice;
    }
  }
  const total = best[en.length]![zh.length]!.cost;
  if (total / en.length > 0.45) return null;

  const result: Block[] = en.map((block) => ({ ...block }));
  for (let i = en.length, j = zh.length; i + j > 0; ) {
    const [a, b] = best[i]![j]!.from;
    if (a && b) result[i - a]!.zh = zh.slice(j - b, j).map((block) => block.text).join('\n');
    i -= a;
    j -= b;
  }
  return result;
}
