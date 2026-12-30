/** 語音模型吃的取樣率。 */
export const RATE = 16_000;
/** 量音量的格子：每 50 毫秒一格。 */
const FRAME = RATE / 20;

/** 讀出聲音，混成單聲道 16 kHz。影片檔讀它的音軌。 */
export async function decode(file: Blob): Promise<Float32Array> {
  const audio = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await file.arrayBuffer());
  const mono = audio.getChannelData(0);
  for (let channel = 1; channel < audio.numberOfChannels; channel++) {
    const other = audio.getChannelData(channel);
    for (let at = 0; at < mono.length; at++) mono[at]! += other[at]!;
  }
  if (audio.numberOfChannels > 1) for (let at = 0; at < mono.length; at++) mono[at]! /= audio.numberOfChannels;
  return mono;
}

export function loudness(samples: Float32Array): Float32Array {
  return Float32Array.from({ length: Math.ceil(samples.length / FRAME) }, (_, frame) => {
    const end = Math.min(samples.length, (frame + 1) * FRAME);
    let sum = 0;
    for (let at = frame * FRAME; at < end; at++) sum += samples[at]! ** 2;
    return Math.sqrt(sum / (end - frame * FRAME));
  });
}

/** from 到 to 秒之間最安靜的地方。看三格，單獨一格的低點多半只是換氣前的子音。 */
export function quietest(levels: Float32Array, from: number, to: number): number {
  const first = Math.max(1, Math.round(from * 20));
  const last = Math.min(levels.length - 2, Math.round(to * 20));
  let best = first;
  let low = Infinity;
  for (let frame = first; frame <= last; frame++) {
    const level = levels[frame - 1]! + levels[frame]! + levels[frame + 1]!;
    if (level < low) [low, best] = [level, frame];
  }
  return (best + 0.5) / 20;
}

/** 切成最多 most 秒的段落，切在停頓的地方，才不會把一個字切成兩半。 */
export function pieces(levels: Float32Array, seconds: number, most: number): { from: number; to: number }[] {
  const all = [];
  let from = 0;
  while (seconds - from > most) {
    const to = quietest(levels, from + most * 0.6, from + most);
    all.push({ from, to });
    from = to;
  }
  all.push({ from, to: seconds });
  return all;
}
