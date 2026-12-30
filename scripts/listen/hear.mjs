// 聽寫一個資料夾裡的 mp3，記下每個字的時間，存成同名的 json：[[字, 開始, 結束], …]。做過的跳過。
//   cd scripts/audio && npm install && node ../listen/hear.mjs <資料夾> [第幾份 共幾份]
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const loaded = await import(pathToFileURL(createRequire(`${process.cwd()}/`).resolve('@huggingface/transformers')).href);
const pipeline = loaded.pipeline ?? loaded.default.pipeline;
const [folder, part = 0, of = 1] = process.argv.slice(2);
const hear = await pipeline('automatic-speech-recognition', process.env.HEAR ?? 'onnx-community/whisper-base.en_timestamped', { dtype: 'q8', device: 'cpu', session_options: { intraOpNumThreads: 2 } });
const RATE = 16_000;
/** 整段丟進去會漏掉幾十秒，所以先在 18 到 27 秒之間最安靜的地方切開，一段一段聽。 */
function cuts(samples) {
  const places = [0];
  while (samples.length - places.at(-1) > 28 * RATE) {
    const from = places.at(-1);
    let best = Infinity;
    let at = 0;
    for (let start = from + 18 * RATE; start < from + 27 * RATE; start += RATE / 20) {
      let loud = 0;
      for (let index = start; index < start + RATE * 0.3; index += 4) loud += Math.abs(samples[index] ?? 0);
      if (loud < best) { best = loud; at = start + RATE * 0.15; }
    }
    places.push(Math.round(at));
  }
  return places;
}
for (const name of readdirSync(folder).filter((file) => file.endsWith('.mp3')).filter((_, index) => index % of === Number(part))) {
  const out = `${folder}/${name.replace('.mp3', '.json')}`;
  if (existsSync(out)) continue;
  const raw = spawnSync('ffmpeg', ['-v', 'error', '-i', `${folder}/${name}`, '-ar', '16000', '-ac', '1', '-f', 'f32le', '-'], { maxBuffer: 1e9 }).stdout;
  const samples = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  const places = cuts(samples);
  const words = [];
  for (const [index, from] of places.entries()) {
    const { chunks } = await hear(samples.slice(from, places[index + 1]), { return_timestamps: 'word' });
    const shift = (time) => (time === null ? null : Math.round((time + from / RATE) * 100) / 100);
    for (const { text, timestamp: [at, end] } of chunks) words.push([text.trim(), shift(at), shift(end)]);
  }
  writeFileSync(out, JSON.stringify(words));
  console.log(name);
}
