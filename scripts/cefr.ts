/**
 * 產生 src/data/cefr.ts。資料：https://github.com/openlanguageprofiles/olp-en-cefrj
 * 用法：node scripts/cefr.ts <olp-en-cefrj 資料夾>
 */
import { readFileSync, writeFileSync } from 'node:fs';

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const folder = process.argv[2]!;
const lowest = new Map<string, number>();
for (const file of ['cefrj-vocabulary-profile-1.5.csv', 'octanove-vocabulary-profile-c1c2-1.0.csv']) {
  for (const line of readFileSync(`${folder}/${file}`, 'utf8').split('\n').slice(1)) {
    const [heads = '', , level = ''] = line.trim().split(',');
    const rank = LEVELS.indexOf(level);
    if (rank < 0) continue;
    // 只收單一個字；a.m.、CD player 這類不收
    for (const word of heads.toLowerCase().split('/')) {
      if (/^[a-zé'-]+$/.test(word)) lowest.set(word, Math.min(rank, lowest.get(word) ?? rank));
    }
  }
}
const lines = LEVELS.map((level, rank) => `  ${level}: '${[...lowest].filter(([, at]) => at === rank).map(([word]) => word.replace("'", "\\'")).sort().join(' ')}',`);
writeFileSync(
  new URL('../src/data/cefr.ts', import.meta.url),
  `/**
 * 單字的 CEFR 等級，由 scripts/cefr.ts 產生。一個字有幾種詞性時取最淺的等級。
 * A1–B2：The CEFR-J Wordlist Version 1.5. Compiled by Yukio Tono, Tokyo University of Foreign Studies.
 * C1–C2：Octanove Vocabulary Profile C1/C2 1.0，CC BY-SA 4.0，Octanove Labs。
 */
export const CEFR = {
${lines.join('\n')}
};
`,
);
console.log(LEVELS.map((level, rank) => `${level} ${[...lowest.values()].filter((at) => at === rank).length}`).join('，'));
