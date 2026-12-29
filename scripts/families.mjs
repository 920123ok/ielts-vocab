// 從 bonaysoft/engra（MIT）的字根樹產生詞形家族：fluctuate → fluctuation。
// 用法：node scripts/families.mjs <engra 資料夾>
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CEFR } from '../src/data/cefr.ts';
import { ROOTS } from '../src/data/roots.ts';

const engra = process.argv[2];
const seed = [...readFileSync(new URL('../src/data/seed.ts', import.meta.url), 'utf8').matchAll(/^  \['([^']+)'/gm)].map((match) => match[1]);
const ours = ROOTS.trim().split('\n').flatMap((line) => line.split('|')[2].split(';').map((entry) => entry.split(' ')[0].replace(/\(.*?\)|-/g, '')));
const common = new Set([...Object.values(CEFR).flatMap((words) => words.split(' ')), ...seed, ...ours]);
for (const list of ['IELTS', 'TOEFL', 'CET6']) {
  const words = JSON.parse(readFileSync(join(engra, 'dict/glossaries', `${list}.json`), 'utf8'));
  for (const word of Array.isArray(words) ? words : Object.keys(words)) if (typeof word === 'string') common.add(word);
}
const british = (word) => [word.replace(/iz(e|ed|es|ing|ation)$/, 'is$1'), word].find((form) => common.has(form));

const families = new Map();
for (const file of readdirSync(join(engra, 'dict/roots'))) {
  // 縮排兩格的 name 是字根底下第一層，它和底下所有的字算同一家
  const branches = readFileSync(join(engra, 'dict/roots', file), 'utf8').split(/^ {2}- name: /m).slice(1);
  for (const branch of branches) {
    const names = [branch.split('\n')[0], ...[...branch.matchAll(/^ +- name: (.+)$/gm)].map((match) => match[1])];
    const words = [...new Set(names.flatMap((name) => british(name.trim()) ?? []))].filter((word) => /^[a-z]{3,}$/.test(word));
    if (words.length > 1 && words.length <= 14) families.set([...words].sort().join(' '), words);
  }
}
const lines = [...families.values()].map((words) => words.join(' ')).sort();
writeFileSync(new URL('../src/data/families.ts', import.meta.url), `/**
 * 詞形家族，由 scripts/families.mjs 產生，只留常見字。
 * 資料：engra，Copyright © 2023 Ambor，MIT License，https://github.com/bonaysoft/engra
 */
export const FAMILIES = \`
${lines.join('\n')}
\`;
`);
console.log(lines.length, '家');
