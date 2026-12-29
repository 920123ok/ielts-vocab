import { expect, it } from 'vitest';
import { bare, takeEvents, toWav } from '../src/speech/pcm';

it('SSE 切在任何位置都拼得回來', () => {
  const text = 'data: {"n":1}\r\n\r\ndata: {"n":2}\n\n';
  for (let cut = 0; cut <= text.length; cut++) {
    const got: unknown[] = [];
    const rest = takeEvents(text.slice(0, cut), (event) => got.push(event));
    takeEvents(rest + text.slice(cut), (event) => got.push(event));
    expect(got).toEqual([{ n: 1 }, { n: 2 }]);
  }
});

it('接成 WAV，去掉檔頭後和原本的聲音一樣', async () => {
  const wav = new Uint8Array(await toWav([new Uint8Array([1, 2]), new Uint8Array([3, 4, 5, 6])]).arrayBuffer());
  expect(wav).toHaveLength(50);
  expect([...bare(wav)]).toEqual([1, 2, 3, 4, 5, 6]);
  expect([...bare(new Uint8Array([9, 8]))]).toEqual([9, 8]);
});
