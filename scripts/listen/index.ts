// 做出聽力示範的目錄和 VOA 的逐句稿。
// UBC、牛津、MIT、耶魯的錄音和聽寫放在同一個資料夾的 ubc/、oxford/、mit/、yale/ 裡。
//   node scripts/listen/index.ts <hear.mjs 用的資料夾> <VOA 清單 json：[{ id, mp3, sec }]>
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { align, type Heard, type Row } from './align.ts';

const [folder = '', listing = ''] = process.argv.slice(2);
const at = (path: string) => new URL(`../../${path}`, import.meta.url);
const read = (path: string | URL) => JSON.parse(readFileSync(path, 'utf8'));
const cut = new Intl.Segmenter('en', { granularity: 'sentence' });
const LONG = 32;
/** 太長的句子從標點斷開，一次聽一段。 */
const pieces = (text: string): string[] => [...cut.segment(text)].flatMap(({ segment }) => {
  const words = segment.trim().split(/\s+/);
  if (words.length <= LONG) return [words.join(' ')];
  const middle = words.length / 2;
  const breaks = words.flatMap((word, index) => (/[,;:—–]$/.test(word) && index > 5 && index < words.length - 6 ? [index + 1] : []));
  const best = breaks.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0];
  return best ? [words.slice(0, best).join(' '), words.slice(best).join(' ')] : [words.join(' ')];
}).filter(Boolean);

const samples = [];
for (const part of readFileSync(new URL('talks.txt', import.meta.url), 'utf8').split(/^# /m).slice(1)) {
  const [id, section, tier, topic, pic, title, zh] = part.split('\n')[0]!.split('|').map((cell) => cell.trim());
  const rows = read(at(`public/listen/${id}.json`)) as Row[];
  samples.push({ id, title, zh, part: Number(section), topic, pic, tier: Number(tier), seconds: Math.round(rows.at(-1)![1]) });
}
for (const by of ['ubc', 'oxford', 'mit', 'yale']) for (const part of readFileSync(new URL(`${by}.txt`, import.meta.url), 'utf8').split(/^# /m).slice(1)) {
  const [head = '', ...text] = part.trim().split('\n');
  const [id, tier, topic, pic, title, zh] = head.split('|').map((cell) => cell.trim());
  const { rows, covered } = align(text.flatMap(pieces), read(`${folder}/${by}/${id}.json`) as Heard[]);
  console.log(id, `對上 ${Math.round(covered * 100)}%，${rows.length} 句`);
  writeFileSync(at(`public/listen/${id}.json`), `${JSON.stringify(rows)}\n`);
  samples.push({ id, title, zh, by, topic, pic, tier: Number(tier), seconds: Math.round(rows.at(-1)![1]) });
}
const library = new Map((read(at('public/library/index.json')).articles as { id: string; title: string; titleZh?: string; topic: string; pic: string; tier: number; date: string }[]).map((one) => [one.id, one]));
const voa = [];
for (const { id, mp3, sec } of read(listing) as { id: string; mp3: string; sec: number }[]) {
  const article = library.get(id);
  const heard = `${folder}/${id}.json`;
  if (!article || !existsSync(heard)) { console.log(id, '缺稿子或聽寫'); continue; }
  const { blocks } = read(at(`public/library/${id}.json`)) as { blocks: { text: string }[] };
  const { rows, covered } = align(blocks.flatMap(({ text }) => pieces(text)), read(heard) as Heard[]);
  if (covered < 0.85 || rows.length < 10) { console.log(id, article.title, `只對上 ${Math.round(covered * 100)}%，不收`); continue; }
  writeFileSync(at(`public/listen/${id}.json`), `${JSON.stringify(rows)}\n`);
  const { title, titleZh, topic, pic, tier, date } = article;
  voa.push({ date, sample: { id, title, ...(titleZh && { zh: titleZh }), topic, pic, tier, seconds: Math.round(sec), audio: mp3 } });
}
// 短的在前面，容易開始
samples.push(...voa.sort((a, b) => a.sample.tier - b.sample.tier || a.sample.seconds - b.sample.seconds).map(({ sample }) => sample));
writeFileSync(at('public/listen/index.json'), `[\n${samples.map((one) => JSON.stringify(one)).join(',\n')}\n]\n`);
console.log(samples.length, '段');
