// 把 Open English WordNet（CC BY 4.0）切成小檔，查字時只抓開頭相符的那一個。
// 用法：node scripts/dictionary.mjs <english-wordnet-2025-json 解壓縮的資料夾>
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { shardOf } from '../src/read/dictionary.ts';

const source = process.argv[2];
const files = readdirSync(source).filter((name) => name.endsWith('.json'));
const read = (name) => JSON.parse(readFileSync(join(source, name), 'utf8'));
const synsets = Object.assign({}, ...files.filter((name) => /^(noun|verb|adj|adv)\./.test(name)).map(read));

const SENSES = 6;
const shards = new Map();
for (const file of files.filter((name) => name.startsWith('entries-'))) {
  for (const [word, entry] of Object.entries(read(file))) {
    // 專有名詞和動植物、化學品的多字名稱幾乎查不到，不收
    if (!/^[a-z][a-z' -]*$/.test(word)) continue;
    const parts = Object.entries(entry).map(([pos, { sense }]) => [pos[0], sense.slice(0, SENSES).map(({ synset }) => {
      const { definition, example = [], members } = synsets[synset];
      return [definition[0], example.map((one) => (typeof one === 'string' ? one : one.text)).slice(0, 2), members.filter((member) => member !== word).slice(0, 4)];
    })]);
    if (word.includes(' ') && !parts.some(([pos, senses]) => pos === 'v' || senses.some(([, examples]) => examples.length > 0))) continue;
    const ipa = Object.values(entry).flatMap(({ pronunciation = [] }) => pronunciation).find(({ variety }) => variety === 'GB')?.value ?? '';
    const shard = shardOf(word);
    if (!shards.has(shard)) shards.set(shard, {});
    shards.get(shard)[word] = [ipa, parts];
  }
}
const target = new URL('../public/dictionary/', import.meta.url);
rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
for (const [shard, words] of shards) writeFileSync(new URL(`${shard}.json`, target), JSON.stringify(words));
console.log(`${[...shards.values()].reduce((sum, words) => sum + Object.keys(words).length, 0)} 個字，${shards.size} 個檔`);
