// 在本機產生示範卡的英式發音，並用語音辨識檢查有沒有唸對。需要 Node 24 和 ffmpeg。
//   cd scripts/audio && npm install
//   node generate.mjs bf_emma                     全部重做
//   node generate.mjs bf_emma tuition affluent    只重做這幾個單字
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pipeline } from '@huggingface/transformers';
import { KokoroTTS } from 'kokoro-js';
import { SEED_CARDS } from '../../src/data/seed.ts';
import { clipName } from '../../src/speech/clips.ts';

const [voice, ...only] = process.argv.slice(2);
const out = new URL(`../../public/audio/${voice}/`, import.meta.url).pathname;
mkdirSync(out, { recursive: true });

const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'fp32', device: 'cpu' });
const asr = await pipeline('automatic-speech-recognition', 'onnx-community/whisper-base.en', { dtype: 'fp32', device: 'cpu' });

function ffmpeg(args, input) {
  const run = spawnSync('ffmpeg', ['-v', 'error', '-i', '-', ...args], { input, maxBuffer: 1e8 });
  if (run.status !== 0) throw new Error(String(run.stderr));
  return run.stdout;
}

// 去掉頭尾靜音，統一音量
const trim = 'silenceremove=start_periods=1:start_threshold=-45dB';
const filter = `${trim},areverse,${trim},areverse,adelay=60,apad=pad_dur=0.12,loudnorm=I=-18:TP=-2`;
const encode = (wav) => ffmpeg(['-af', filter, '-ar', '24000', '-ac', '1', '-b:a', '40k', '-f', 'mp3', '-'], wav);

// Whisper 會寫成美式拼法和數字，比對前先統一
const plain = (text) =>
  text.toLowerCase().replace(/\b16\b/g, 'sixteen').replace(/[^a-z ]/g, '').replace(/is(e|ed|ation)\b/g, 'iz$1').replace(/ll/g, 'l').trim();

async function hears(mp3) {
  const raw = ffmpeg(['-ar', '16000', '-ac', '1', '-f', 'f32le', '-'], mp3);
  const samples = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  return (await asr(samples)).text.trim();
}

// Kokoro 唸很短的內容時，尾巴偶爾會多出雜音，換標點或語速通常能避開
const wordVariants = (word) =>
  [`${word}.`, word, `${word}!`, `${word},`, `"${word}"`, `${word}?`].flatMap((text) => [1, 0.9, 0.8].map((speed) => ({ text, speed })));

const unsure = [];
for (const card of SEED_CARDS) {
  if (only.length > 0 && !only.includes(card.word)) continue;
  const jobs = [['word', card.word, wordVariants(card.word)]];
  if (only.length === 0) jobs.push(['example', card.example, [1, 0.95, 0.9].map((speed) => ({ text: card.example, speed }))]);
  for (const [kind, expected, variants] of jobs) {
    let first;
    let good;
    for (const { text, speed } of variants) {
      const mp3 = encode(Buffer.from((await tts.generate(text, { voice, speed })).toWav()));
      const heard = await hears(mp3);
      first ??= { mp3, heard };
      if (plain(heard) === plain(expected)) {
        good = mp3;
        break;
      }
    }
    if (!good) unsure.push(`${expected} → ${first.heard}`);
    writeFileSync(out + clipName(card.word, kind), good ?? first.mp3);
  }
}
console.log(`${voice} 完成。辨識不一致，請人工聽一次：`, unsure);
