import { toWav } from '../speech/pcm';
import { askGemini, type Access } from '../read/gemini';
import { decode, loudness, pieces, quietest, RATE } from './audio';
import { joinCues, seconds, type Line } from './transcript';
import type { Answer, Ask } from './whisper.worker';

const SYSTEM = 'You transcribe English recordings for language learners. Write exactly what is said, word for word, with normal punctuation and capital letters. One sentence per item. Never summarise, translate, correct, or invent speech. Leave out music and sound effects.';
const PROMPT = 'Transcribe all the speech. For each sentence give the time it starts as MM:SS (or H:MM:SS), counted from the beginning.';
const SCHEMA = { type: 'object', properties: { lines: { type: 'array', items: { type: 'object', properties: { time: { type: 'string' }, text: { type: 'string' } }, required: ['time', 'text'] } } }, required: ['lines'] };
interface Reply { lines: { time: string; text: string }[] }

const inOrder = ({ lines }: Reply): Line[] => {
  const cues: Line[] = [];
  for (const { time, text } of lines) {
    const at = seconds(time);
    if (!text.trim() || !Number.isFinite(at) || at < (cues.at(-1)?.at ?? 0)) continue;
    if (cues.length) cues.at(-1)!.end = at;
    cues.push({ at, end: null, text: text.trim() });
  }
  return cues;
};

/** 公開的 YouTube 影片：只把網址給 Gemini，由 Google 自己讀影片。 */
export async function hearYouTube(id: string, access: Access, signal: AbortSignal): Promise<Line[]> {
  const media = { fileData: { fileUri: `https://www.youtube.com/watch?v=${id}`, mimeType: 'video/mp4' } };
  return joinCues(inOrder(await askGemini<Reply>({ access, system: SYSTEM, prompt: PROMPT, schema: SCHEMA, media, signal })));
}

const base64 = async (blob: Blob) => (await new Promise<string>((done, fail) => {
  const reader = new FileReader();
  reader.onload = () => done(reader.result as string);
  reader.onerror = () => fail(reader.error);
  reader.readAsDataURL(blob);
})).replace(/^.*?,/, '');

function wav(samples: Float32Array): Blob {
  const pcm = Int16Array.from(samples, (value) => Math.max(-1, Math.min(1, value)) * 32767);
  return toWav([new Uint8Array(pcm.buffer)], RATE);
}

type Hear = (samples: Float32Array, signal: AbortSignal) => Promise<Line[]>;

/** Gemini 給的時間只到整秒，移到附近的停頓，重播才不會切到字。 */
export const settle = (cues: readonly Line[], levels: Float32Array): Line[] => {
  const starts = cues.map(({ at }) => (at < 0.5 ? 0 : quietest(levels, at - 0.6, at + 0.9)));
  return cues.map((cue, index) => ({ ...cue, at: starts[index]!, end: starts[index + 1] ?? cue.end }));
};
const byGemini = (access: Access): Hear => async (samples, signal) =>
  settle(inOrder(await askGemini<Reply>({ access, system: SYSTEM, prompt: PROMPT, schema: SCHEMA, media: { inlineData: { mimeType: 'audio/wav', data: await base64(wav(samples)) } }, signal })), loudness(samples));

/** 在這台裝置上跑 Whisper。 */
function byDevice(onLoad: (part: number) => void, signal: AbortSignal): Hear {
  const worker = new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module', name: 'whisper' });
  signal.addEventListener('abort', () => worker.terminate());
  return (samples) => new Promise((done, fail) => {
    worker.onerror = () => fail(new Error('whisper'));
    worker.onmessage = ({ data }: MessageEvent<Answer>) => {
      if (data.kind === 'load') onLoad(data.part);
      else if (data.kind === 'text') done(data.cues);
      else if (data.kind === 'problem') fail(new Error(data.message));
    };
    worker.postMessage({ samples } satisfies Ask, [samples.buffer]);
  });
}

interface Job {
  file: Blob;
  /** 上次聽寫到第幾秒，從那裡接著做。 */
  from: number;
  before: readonly Line[];
  /** 沒有就在這台裝置上做。 */
  access: Access | null;
  signal: AbortSignal;
  onLoad: (part: number) => void;
  /** 每聽完一段就回報，邊做邊能練。heardTo 是 undefined 表示全部做完。 */
  onLines: (lines: Line[], heardTo: number | undefined, part: number) => void;
}

/** 把聲音切段，一段一段轉成句子。 */
export async function transcribe({ file, from, before, access, signal, onLoad, onLines }: Job): Promise<void> {
  const stop = new AbortController();
  const both = AbortSignal.any([signal, stop.signal]);
  try {
    const samples = await decode(file);
    both.throwIfAborted();
    const total = samples.length / RATE;
    const rest = samples.subarray(Math.round(from * RATE));
    // Whisper 一次聽 30 秒；Gemini 一次請求上限 20 MB，五分鐘的 WAV 編碼後約 13 MB
    const hear = access ? byGemini(access) : byDevice(onLoad, both);
    let cues = [...before];
    const parts = pieces(loudness(rest), rest.length / RATE, access ? 300 : 28);
    for (const [index, part] of parts.entries()) {
      const heard = await hear(rest.slice(Math.round(part.from * RATE), Math.round(part.to * RATE)), both);
      both.throwIfAborted();
      const shift = from + part.from;
      const to = from + part.to;
      cues = joinCues([...cues, ...heard.map(({ at, end, text }) => ({ at: at + shift, end: Math.min(to, (end ?? Infinity) + shift), text })).filter(({ text }) => /[\p{L}\p{N}]/u.test(text))]);
      onLines(cues, index === parts.length - 1 ? undefined : to, to / total);
    }
  } finally {
    stop.abort();
  }
}
