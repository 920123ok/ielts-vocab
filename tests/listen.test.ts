import { describe, expect, it } from 'vitest';
import { compare, lineAt, parseTranscript, toArticle, videoId } from '../src/listen/transcript';

describe('YouTube 網址', () => {
  it.each([
    ['https://www.youtube.com/watch?v=abcdefghijk&t=30s', 'abcdefghijk'],
    ['https://youtu.be/abcdefghijk?si=abc', 'abcdefghijk'],
    ['https://m.youtube.com/shorts/abcdefghijk', 'abcdefghijk'],
    ['youtube.com/live/abcdefghijk', 'abcdefghijk'],
    ['https://www.youtube.com/embed/abcdefghijk', 'abcdefghijk'],
    ['abcdefghijk', 'abcdefghijk'],
    ['https://example.com/watch?v=abcdefghijk', null],
    ['https://www.youtube.com/@channel', null],
    ['hello', null],
  ])('%s', (input, id) => expect(videoId(input)).toBe(id));
});

describe('讀字幕', () => {
  it('YouTube 複製出來的：時間和文字分行，併成完整句子', () => {
    expect(parseTranscript('0:00\nThe sea was calm\n0:03\nthat morning. Nobody\n0:06\nexpected the storm.\n1:02:05\n[Music]\n1:02:09\nThe end.')).toEqual([
      { at: 0, end: 18, text: 'The sea was calm that morning. Nobody expected the storm.' },
      { at: 3729, end: null, text: 'The end.' },
    ]);
  });
  it('時間後面多一行「1 分鐘 5 秒」給螢幕報讀用的，要略過', () => {
    expect(parseTranscript('0:05\n5 seconds\nHello there.\n1:05\n1 minute, 5 seconds\nGood night.\n1:09\n1 分鐘 9 秒鐘\nBye.').map(({ text }) => text)).toEqual(['Hello there.', 'Good night.', 'Bye.']);
  });
  it('時間和文字同一行', () => {
    expect(parseTranscript('0:01 Hello there.\n(0:04) How are you?')).toEqual([{ at: 1, end: 4, text: 'Hello there.' }, { at: 4, end: null, text: 'How are you?' }]);
  });
  it('SRT 和 VTT 檔', () => {
    const lines = [{ at: 1.5, end: 3, text: 'Hello there.' }, { at: 4, end: 6, text: 'Fine.' }];
    expect(parseTranscript('1\n00:00:01,500 --> 00:00:03,000\nHello\nthere.\n\n2\n00:00:04,000 --> 00:00:06,000\n<i>Fine.</i>\n')).toEqual(lines);
    expect(parseTranscript('WEBVTT\n\n00:01.500 --> 00:03.000 align:start\nHello there.\n\n00:04.000 --> 00:06.000\nFine.')).toEqual(lines);
  });
  it('自動字幕沒有標點，太長就斷開', () => {
    const lines = parseTranscript(Array.from({ length: 12 }, (_, index) => `0:${String(index * 4).padStart(2, '0')}\nso we went down to the river`).join('\n'));
    expect(lines.length).toBeGreaterThan(3);
    expect(lines.every(({ text }) => text.split(' ').length <= 28)).toBe(true);
  });
  it('沒有時間就沒辦法用', () => expect(parseTranscript('Just some text.')).toEqual([]));
});

it('找出正在唸的那一句', () => {
  const lines = [{ at: 2, end: 4, text: 'a' }, { at: 4, end: 9, text: 'b' }];
  expect([0, 2, 3.9, 4, 100].map((time) => lineAt(lines, time))).toEqual([-1, 0, 0, 1, 1]);
});

describe('聽寫比對', () => {
  const marks = (heard: string, line: string) => compare(heard, line).map(({ text, right }) => (right ? text : `*${text}`)).join(' ');
  it('大小寫、標點不算錯', () => expect(marks('the seas calm its fine', "The sea's calm. It's fine!")).toBe("The sea's calm. It's fine!"));
  it('漏字和錯字標在原句上，後面照樣對得齊', () => expect(marks('the was calm that evening', 'The sea was calm that morning.')).toBe('The *sea was calm that *morning.'));
  it('什麼都沒寫就全錯', () => expect(marks('', 'Hello there.')).toBe('*Hello *there.'));
});

it('轉成文章時幾句併成一段', () => {
  const article = toArticle('片名', Array.from({ length: 7 }, (_, at) => ({ at, end: null, text: `Line ${at}.` })));
  expect(article.chapters[0]!.blocks).toHaveLength(2);
  expect(article.chapters[0]!.blocks[0]!.text).toBe('Line 0. Line 1. Line 2. Line 3. Line 4.');
});
