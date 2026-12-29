import { describe, expect, it } from 'vitest';
import { align } from '../../scripts/library/align';
import { tidy, toTaiwan } from '../../scripts/library/text';

describe('整理英文', () => {
  it.each([
    ['The  sea\u00a0is\n warm .', 'The sea is warm.'],
    ['Plants need water (Figure 1).', 'Plants need water.'],
    ['It grew fast (see Figures 2A, B) last year.', 'It grew fast last year.'],
    ['Bees dance [1, 2] and fly [3–5].', 'Bees dance and fly.'],
    ['They live in groups.There is a queen.', 'They live in groups. There is a queen.'],
    ['Read it on SciDev.Net or in the U.S. today.', 'Read it on SciDev.Net or in the U.S. today.'],
    ['“It works,”she said', '“It works,” she said'],
    ['for our kids” [Fisheries and Oceans Canada; https://www.dfo-mpo.gc.ca/a.html]. Then', 'for our kids”. Then'],
  ])('%s', (input, output) => expect(tidy(input)).toBe(output));
});

describe('整理中文', () => {
  it('簡體轉成台灣用語的繁體', () => {
    expect(toTaiwan('这个软件的质量很好')).toBe('這個軟體的質量很好');
  });

  it('先斷詞再轉，不會把相鄰的字誤認成一個詞', () => {
    expect(toTaiwan('学生发现这种类型并为未来准备')).toBe('學生發現這種類型並為未來準備');
    expect(toTaiwan('每分钟喂食两周，岩层里制备')).toBe('每分鐘餵食兩週，岩層裡製備');
  });

  it('換成台灣說法', () => {
    expect(toTaiwan('通过人工智能分析社交媒体上的视频和视频游戏')).toBe('通過人工智慧分析社群媒體上的影片和電玩遊戲');
  });

  it('引號換成「」，左右寫反的也一樣', () => {
    expect(toTaiwan('他说“你好”，叫做”害羞” —— 很常见')).toBe('他說「你好」，叫做「害羞」——很常見');
  });

  it('半形標點換成全形，英文裡的標點不動', () => {
    expect(toTaiwan('空气, 水与土地— —共同运作: 为生命(人类)服务. 例如 Smith, J. 说')).toBe('空氣，水與土地——共同運作：為生命（人類）服務。例如 Smith, J. 說');
  });
});

describe('中英段落對齊', () => {
  const text = (value: string) => ({ kind: 'text' as const, text: value });
  const head = (value: string) => ({ kind: 'heading' as const, text: value });

  it('段落數一樣就一段配一段', () => {
    const en = [head('Abstract'), text('a'.repeat(300)), text('b'.repeat(90))];
    const zh = [head('摘要'), text('甲'.repeat(100)), text('乙'.repeat(30))];
    expect(align(en, zh)?.map((block) => block.zh)).toEqual(['摘要', '甲'.repeat(100), '乙'.repeat(30)]);
  });

  it('中文多分了一段時，兩段都配給同一段英文', () => {
    const en = [text('a'.repeat(300)), text('b'.repeat(300)), text('c'.repeat(120))];
    const zh = [text('甲'.repeat(100)), text('乙'.repeat(50)), text('丙'.repeat(50)), text('丁'.repeat(40))];
    expect(align(en, zh)?.map((block) => block.zh)).toEqual(['甲'.repeat(100), `${'乙'.repeat(50)}\n${'丙'.repeat(50)}`, '丁'.repeat(40)]);
  });

  it('英文多了一段時，那一段沒有中文', () => {
    const en = [text('a'.repeat(300)), text('x'.repeat(290)), text('b'.repeat(90)), text('c'.repeat(200)), text('d'.repeat(260)), text('e'.repeat(150))];
    const zh = [text('甲'.repeat(100)), text('乙'.repeat(30)), text('丙'.repeat(66)), text('丁'.repeat(87)), text('戊'.repeat(50))];
    expect(align(en, zh)?.map((block) => block.zh?.[0])).toEqual(['甲', undefined, '乙', '丙', '丁', '戊']);
  });

  it('長度差太多，看起來不是同一篇就不配', () => {
    const en = [text('a'.repeat(900)), text('b'.repeat(20)), text('c'.repeat(700))];
    const zh = [text('甲'.repeat(5)), text('乙'.repeat(400)), text('丙'.repeat(8))];
    expect(align(en, zh)).toBeNull();
  });
});
