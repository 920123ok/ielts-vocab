import { afterEach, describe, expect, it, vi } from 'vitest';
import { loudness, pieces, quietest, RATE } from '../src/listen/audio';
import { episodesOf, showId } from '../src/listen/podcasts';
import { settle } from '../src/listen/transcribe';
import { parseTranscript } from '../src/listen/transcript';
import { fromFile, fromLink } from '../src/listen/videos';
import { sharedLink } from '../src/lib/shared';

/** 每一段 [秒數, 有沒有聲音]。 */
const sound = (...parts: [number, boolean][]) => Float32Array.from(parts.flatMap(([seconds, on]) => Array.from({ length: seconds * RATE }, (_, at) => (on ? Math.sin(at) / 2 : 0))));

describe('切音檔', () => {
  it('短的不切', () => expect(pieces(loudness(sound([3, true])), 3, 28)).toEqual([{ from: 0, to: 3 }]));
  it('切在停頓的地方，頭尾相接，每段都不超過上限', () => {
    const samples = sound([7, true], [1, false], [9, true], [1, false], [6, true]);
    const parts = pieces(loudness(samples), 24, 10);
    expect(parts[0]!.to).toBeGreaterThan(7);
    expect(parts[0]!.to).toBeLessThan(8);
    expect(parts.every(({ from, to }) => to - from <= 10.1)).toBe(true);
    expect(parts.every(({ from }, at) => from === (parts[at - 1]?.to ?? 0))).toBe(true);
    expect(parts.at(-1)!.to).toBe(24);
  });
  it('整秒的時間移到附近的停頓，前一句跟著改結尾', () => {
    const levels = loudness(sound([4, true], [0.5, false], [4, true]));
    const [first, second] = settle([{ at: 0, end: 4, text: 'a' }, { at: 4, end: null, text: 'b' }], levels);
    expect(quietest(levels, 3.4, 4.9)).toBe(second!.at);
    expect(second!.at).toBeGreaterThan(4);
    expect(second!.at).toBeLessThan(4.5);
    expect(first).toEqual({ at: 0, end: second!.at, text: 'a' });
  });
});

describe('素材', () => {
  it('歌詞檔 LRC 和 ASS 字幕檔', () => {
    expect(parseTranscript('[ti:Song]\n[00:01.50]Hello there.\n[00:04.00] Fine.')).toEqual([{ at: 1.5, end: 4, text: 'Hello there.' }, { at: 4, end: null, text: 'Fine.' }]);
    expect(parseTranscript('[Events]\nDialogue: 0,0:00:01.50,0:00:03.00,Default,,0,0,0,,{\\i1}Hello,\\Nthere.\n')).toEqual([{ at: 1.5, end: 3, text: 'Hello, there.' }]);
  });
  it('檔案：檔名當標題，沒有類型就看副檔名', () => {
    expect(fromFile(new File([], 'Unit 3.mp3'))).toMatchObject({ title: 'Unit 3', from: 'file', sound: true, lines: [] });
    expect(fromFile(new File([], 'talk.mkv'))).toMatchObject({ title: 'talk', sound: false });
  });
  it('網址改用 https，檔名當標題', () => expect(fromLink('http://example.com/a/News%20one.mp3?x=1')).toMatchObject({ title: 'News one', from: 'https://example.com/a/News%20one.mp3?x=1', sound: true }));
  it('手機分享來的網址常放在文字裡', () => {
    expect(sharedLink('?title=A&text=Watch%20https%3A%2F%2Fyoutu.be%2Fabcdefghijk%20now')).toBe('https://youtu.be/abcdefghijk');
    expect(sharedLink('')).toBeNull();
  });
});

describe('Podcast 目錄', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('節目網址', () => {
    expect(showId('https://podcasts.apple.com/tw/podcast/a-show/id123456?l=en')).toBe(123456);
    expect(showId('https://example.com/id123')).toBeNull();
  });
  it('只留能播的集數，網址換成 https', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ results: [{ collectionId: 1, trackName: 'Show' }, { trackId: 2, trackName: 'One', releaseDate: '2026-12-01T00:00:00Z', trackTimeMillis: 360_000, episodeUrl: 'http://example.com/proto/http/one.mp3' }] }));
    expect(await episodesOf(1)).toEqual([{ id: 2, name: 'One', date: new Date('2026-12-01T00:00:00Z'), minutes: 6, link: 'https://example.com/proto/https/one.mp3' }]);
  });
});
