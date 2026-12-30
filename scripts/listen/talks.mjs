// 把 talks.txt 的稿子用 Kokoro 唸出來，一句一句接，順便記下每句的時間。需要 Node 24 和 ffmpeg。
//   cd scripts/audio && npm install && node ../listen/talks.mjs [只做這幾篇的代號]
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const load = (name) => import(pathToFileURL(createRequire(`${process.cwd()}/`).resolve(name)).href);
const { KokoroTTS } = await load('kokoro-js');
const only = process.argv.slice(2);
const out = new URL('../../public/listen/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'fp32', device: 'cpu' });
const RATE = 24_000;
const silence = (seconds) => new Float32Array(Math.round(seconds * RATE));
/** 去掉頭尾的靜音，句子的時間才準。 */
function trim(samples) {
  const loud = (value) => Math.abs(value) > 0.004;
  const from = Math.max(0, samples.findIndex(loud) - 0.04 * RATE);
  const to = Math.min(samples.length, samples.findLastIndex(loud) + 0.12 * RATE);
  return samples.slice(from, to);
}
const sentences = (text) => [...new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text)].map(({ segment }) => segment.trim()).filter(Boolean);

for (const part of readFileSync(new URL('talks.txt', import.meta.url), 'utf8').split(/^# /m).slice(1)) {
  const [head, ...rows] = part.trim().split('\n');
  const id = head.split('|')[0].trim();
  if (only.length && !only.includes(id)) continue;
  const voices = {};
  const sound = [silence(0.4)];
  const lines = [];
  let length = sound[0].length;
  const push = (samples) => { sound.push(samples); length += samples.length; };
  let before = '';
  for (const row of rows) {
    const cast = /^([A-Z]) (\w+)$/.exec(row);
    if (cast) { voices[cast[1]] = cast[2]; continue; }
    const [, who, text] = /^([A-Z]): (.+)$/.exec(row) ?? [];
    if (!who) throw new Error(`${id}：看不懂「${row}」`);
    if (before) push(silence(before === who ? 0.65 : 0.3));
    before = who;
    // 太短的句子單獨唸會走音，和下一句一起唸
    const groups = [];
    for (const one of sentences(text)) {
      const last = groups.at(-1);
      if (last && last.split(' ').length < 4) groups[groups.length - 1] = `${last} ${one}`;
      else groups.push(one);
    }
    for (const [index, one] of groups.entries()) {
      if (index) push(silence(0.3));
      const at = length / RATE;
      push(trim((await tts.generate(one, { voice: voices[who], speed: 0.95 })).audio));
      lines.push([at, length / RATE, one].map((value) => (typeof value === 'number' ? Math.round(value * 100) / 100 : value)));
    }
  }
  push(silence(0.6));
  const all = new Float32Array(length);
  let place = 0;
  for (const piece of sound) { all.set(piece, place); place += piece.length; }
  const run = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', '-', '-af', 'loudnorm=I=-18:TP=-2', '-ar', String(RATE), '-b:a', '48k', `${out}${id}.mp3`], { input: Buffer.from(all.buffer), maxBuffer: 1e9 });
  if (run.status) throw new Error(String(run.stderr));
  writeFileSync(`${out}${id}.json`, `${JSON.stringify(lines)}\n`);
  console.log(id, Math.round(length / RATE), '秒', lines.length, '句');
}
