/** Gemini 串流送來的是沒有檔頭的 16 位元單聲道 PCM。 */
export const RATE = 24000;

/** 從一行行的 SSE 取出 JSON；回傳還沒收完的最後一行。 */
export function takeEvents(buffer: string, onEvent: (event: unknown) => void): string {
  const lines = buffer.split(/\r?\n/);
  const rest = lines.pop()!;
  for (const line of lines) if (line.startsWith('data:')) onEvent(JSON.parse(line.slice(5)));
  return rest;
}

/** 有 WAV 檔頭就去掉，只留聲音。 */
export function bare(bytes: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> {
  if (String.fromCharCode(...bytes.subarray(0, 4)) !== 'RIFF') return bytes;
  for (let at = 12; at + 8 <= bytes.length; ) {
    if (String.fromCharCode(...bytes.subarray(at, at + 4)) === 'data') return bytes.slice(at + 8);
    at += 8 + new DataView(bytes.buffer, bytes.byteOffset).getUint32(at + 4, true);
  }
  return bytes.slice(44);
}

/** 接成一個 WAV，存起來之後用一般播放器就能播。 */
export function toWav(chunks: readonly Uint8Array<ArrayBuffer>[], rate = RATE): Blob {
  const size = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const head = new DataView(new ArrayBuffer(44));
  const word = (at: number, text: string) => [...text].forEach((letter, i) => head.setUint8(at + i, letter.charCodeAt(0)));
  word(0, 'RIFF');
  head.setUint32(4, 36 + size, true);
  word(8, 'WAVEfmt ');
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true);
  head.setUint16(22, 1, true);
  head.setUint32(24, rate, true);
  head.setUint32(28, rate * 2, true);
  head.setUint16(32, 2, true);
  head.setUint16(34, 16, true);
  word(36, 'data');
  head.setUint32(40, size, true);
  return new Blob([head, ...chunks], { type: 'audio/wav' });
}

let context: AudioContext | undefined;

/** 要在按按鈕當下呼叫，瀏覽器才准出聲。 */
export function wake(): AudioContext {
  context ??= new AudioContext();
  if (context.state !== 'running') void context.resume().catch(() => undefined);
  return context;
}

/** 收到一段就接著播一段。 */
export function streamPlayer(audio: AudioContext) {
  const playing = new Set<AudioBufferSourceNode>();
  let odd = new Uint8Array(0);
  let next = 0;
  return {
    push(chunk: Uint8Array) {
      // 一個取樣兩個位元組，切在中間的留到下一段
      const bytes = new Uint8Array(odd.length + chunk.length);
      bytes.set(odd);
      bytes.set(chunk, odd.length);
      const count = bytes.length >> 1;
      odd = bytes.slice(count * 2);
      if (count === 0) return;
      const view = new DataView(bytes.buffer);
      const buffer = audio.createBuffer(1, count, RATE);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < count; i++) samples[i] = view.getInt16(i * 2, true) / 32768;
      const source = audio.createBufferSource();
      source.buffer = buffer;
      source.connect(audio.destination);
      // 開頭留一點緩衝，網路慢一下也不會斷
      next = Math.max(next, audio.currentTime + 0.08);
      source.start(next);
      next += buffer.duration;
      playing.add(source);
      source.onended = () => playing.delete(source);
    },
    /** 離播完還有幾毫秒。 */
    left: () => Math.max(0, (next - audio.currentTime) * 1000),
    stop: () => playing.forEach((source) => source.stop()),
  };
}
