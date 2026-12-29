import { describe, expect, it } from 'vitest';
import { chunks, parsePasted, sentenceAt, wordAt } from '../src/read/text';

describe('parsePasted', () => {
  it('第一行短又沒有句點時當標題，空行分段', () => {
    expect(parsePasted('Why Cities Dig\n\nFirst paragraph\nstill first.\n\n\nSecond one.')).toEqual({
      title: 'Why Cities Dig',
      blocks: [{ kind: 'text', text: 'First paragraph still first.' }, { kind: 'text', text: 'Second one.' }],
    });
  });
  it('沒有標題時取前幾個字', () => {
    expect(parsePasted('The council has begun to tear up unused car parks in the centre.').title).toBe('The council has begun to tear up…');
  });
  it('整篇都沒有空行時，每一行算一段', () => {
    expect(parsePasted('One is here.\nTwo is here.').blocks).toHaveLength(2);
  });
  it('修好 PDF 複製出來的行尾連字號', () => {
    expect(parsePasted('A.\n\nIt was an experi-\nment that failed.').blocks.at(-1)!.text).toBe('It was an experiment that failed.');
  });
  it('空白內容', () => expect(parsePasted('  \n ').blocks).toEqual([]));
});

const TEXT = 'Dr. Smith didn’t agree. “It’s a well-known problem,” she said! Prices rose 3.5% in the U.S. last year.';
describe('wordAt', () => {
  const at = (needle: string, offset = 1) => wordAt(TEXT, TEXT.indexOf(needle) + offset)?.text;
  it('點在字中間、字尾都抓到整個字', () => {
    expect(at('agree')).toBe('agree');
    expect(at('agree', 5)).toBe('agree');
  });
  it('縮寫和連字號的字算一個字', () => {
    expect(at('didn')).toBe('didn’t');
    expect(at('known')).toBe('well-known');
  });
  it('點在空白或標點上不選字', () => {
    expect(wordAt('one , two', 4)).toBeNull();
    expect(wordAt('', 0)).toBeNull();
  });
  it('純數字不選', () => expect(at('3.5')).toBeUndefined());
  it('回傳位置，畫面用來標記', () => {
    const word = wordAt(TEXT, TEXT.indexOf('known'))!;
    expect(TEXT.slice(word.start, word.end)).toBe('well-known');
  });
});
describe('chunks', () => {
  it('長段落在句子之間切開，位置對得回原文', () => {
    const list = chunks(TEXT, 60);
    expect(list.length).toBeGreaterThan(1);
    for (const chunk of list) expect(TEXT.slice(chunk.start, chunk.end)).toBe(chunk.text);
    expect(list.map((chunk) => chunk.text).join(' ')).toBe(TEXT);
  });
  it('短段落不切', () => expect(chunks(TEXT, 1000)).toEqual([{ text: TEXT, start: 0, end: TEXT.length }]));
});
describe('sentenceAt', () => {
  const at = (needle: string) => sentenceAt(TEXT, TEXT.indexOf(needle)).text;
  it('頭銜和縮寫的句點不斷句', () => {
    expect(at('agree')).toBe('Dr. Smith didn’t agree.');
    expect(at('last')).toBe('Prices rose 3.5% in the U.S. last year.');
  });
  it('引號包在句子裡', () => expect(at('problem')).toBe('“It’s a well-known problem,” she said!'));
});
