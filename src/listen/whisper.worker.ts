import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers';

import runtime from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import glue from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';

// 執行程式放在自己的網站，只有模型從 Hugging Face 下載
env.backends.onnx.wasm!.wasmPaths = { wasm: runtime, mjs: glue };

export type Ask = { samples: Float32Array };
export type Answer = { kind: 'load'; part: number } | { kind: 'ready' } | { kind: 'text'; cues: { at: number; end: number | null; text: string }[] } | { kind: 'problem'; message: string };

const say = (answer: Answer) => postMessage(answer);
const sizes = new Map<string, { loaded: number; total: number }>();
const ready: Promise<AutomaticSpeechRecognitionPipeline> = pipeline('automatic-speech-recognition', 'onnx-community/whisper-base.en', {
  device: 'wasm',
  dtype: 'q8',
  progress_callback: (progress) => {
    if (progress.status !== 'progress') return;
    sizes.set(progress.file, progress);
    const all = [...sizes.values()];
    say({ kind: 'load', part: all.reduce((sum, { loaded }) => sum + loaded, 0) / Math.max(77_000_000, all.reduce((sum, { total }) => sum + total, 0)) });
  },
});
ready.then(() => say({ kind: 'ready' }), (error: unknown) => say({ kind: 'problem', message: String(error) }));

onmessage = async ({ data }: MessageEvent<Ask>) => {
  try {
    const reply = await (await ready)(data.samples, { return_timestamps: true });
    const { chunks } = reply as { chunks?: unknown };
    say({ kind: 'text', cues: ((chunks ?? []) as { timestamp: [number, number | null]; text: string }[]).map(({ timestamp: [at, end], text }) => ({ at, end, text: text.trim() })) });
  } catch (error) {
    say({ kind: 'problem', message: String(error) });
  }
};
