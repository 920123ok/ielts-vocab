import { describe, expect, it } from 'vitest';
import type { Run } from '../../scripts/library/pdf';
import { readSjk } from '../../scripts/library/sjk';

const run = (text: string, x: number, y: number, extra: Partial<Run> = {}): Run => ({ text, x, y, page: 1, width: text.length * 5, size: 10, family: 'Tahoma', bold: false, ...extra });
const heading = (text: string, x: number, y: number, page = 1) => run(text, x, y, { page, size: 21, bold: true, width: text.length * 11 });
const small = (text: string, x: number, y: number, extra: Partial<Run> = {}) => run(text, x, y, { page: 2, size: 9, ...extra });

/** 仿照 Science Journal for Kids 的版面：每一節各自分兩欄，最後是整頁寬的字彙表和參考文獻。 */
const PDF: Run[] = [
  run('DECEMBER 2021', 484, 753, { size: 11, bold: true }),
  heading('Abstract', 36, 486),
  heading('Introduction', 36, 400),
  run('Big brains need time and energy to grow. We looked at', 37, 461),
  run('1,176 birds and found that care matters. This includes', 37, 448),
  run('feeding the babies for a long time.', 312, 461),
  run('A big ', 37, 370),
  run('brain', 66, 370, { bold: true, width: 26 }),
  run('can be useful. It can help you think and solve prob-', 96, 370),
  run('lems.', 37, 357),
  run('We looked at many birds. Some birds', 37, 339),
  run('get care that can last for weeks or even', 312, 370),
  run('months.', 312, 357),
  run('1', 582, 24),
  run('More free science education resources at: www.sciencejournalforkids.org', 101, 24, { bold: true }),
  run('What do parenting and brain size', 217, 719, { size: 31, family: 'MyriadPro', bold: true }),
  run('Susan Crow, Meghan Pawlowski,', 35, 565, { size: 9 }),
  run('PARROT', 368, 206, { size: 8, family: 'MyriadPro' }),
  heading('Conclusion', 36, 700, 2),
  run('Children need good food too.', 36, 680, { page: 2 }),
  run('Glossary of Key Terms', 223, 500, { page: 2, size: 15, bold: true }),
  small('Brain', 56, 470, { bold: true, width: 24 }),
  small('– the organ that controls the body and lets an', 82, 470),
  small('animal think.', 56, 460),
  small('Methyl group', 56, 440, { bold: true, width: 57 }),
  small('– a small molecule (—CH3).', 115, 440),
  run('REFERENCES', 69, 200, { page: 2, size: 13, bold: true }),
  run('Michael Griesser, Szymon M. Drobniak, and Carel P. van', 69, 180, { page: 2 }),
  run('Schaik (2021)', 69, 168, { page: 2 }),
  run('Parental provisioning drives brain size in birds.', 140, 168, { page: 2 }),
  heading('Check your understanding', 153, 673, 3),
  run('Why do some birds have big brains?', 116, 628, { page: 3 }),
];

describe('Science Journal for Kids 的 PDF', () => {
  const article = readSjk(PDF);

  it('一節一節讀，每節先左欄再右欄，跨欄的句子和斷行的字都接回去', () => {
    expect(article.blocks).toEqual([
      { kind: 'heading', text: 'Abstract' },
      { kind: 'text', text: 'Big brains need time and energy to grow. We looked at 1,176 birds and found that care matters. This includes feeding the babies for a long time.' },
      { kind: 'heading', text: 'Introduction' },
      { kind: 'text', text: 'A big brain can be useful. It can help you think and solve problems.' },
      { kind: 'text', text: 'We looked at many birds. Some birds get care that can last for weeks or even months.' },
      { kind: 'heading', text: 'Conclusion' },
      { kind: 'text', text: 'Children need good food too.' },
    ]);
  });

  it('字型讓句首的 S、H 變成小寫時改回大寫，縮寫後面不動；圖裡的標籤和圖號不要', () => {
    const lines = [
      heading('results', 36, 700),
      run('Dry plants burn easily (Fig. 1). so we asked a question, e.g. how fires start.', 37, 680),
      run('how do we know that the dams protect all of the land?', 37, 655),
      run('Water treated with lower electric current', 37, 630),
      run('Bacteria are not killed.', 37, 605),
      run('Some bacteria are killed.', 37, 580),
      run('We were very happy with what we found in the end.', 37, 555),
    ];
    expect(readSjk(lines).blocks.map((block) => block.text)).toEqual([
      'Results',
      'Dry plants burn easily. So we asked a question, e.g. how fires start.',
      'How do we know that the dams protect all of the land?',
      'We were very happy with what we found in the end.',
    ]);
  });

  it('右欄的字連著經過左欄的標題時，兩欄各自讀完', () => {
    const { blocks } = readSjk([
      heading('Methods', 36, 700),
      run('Left one is here.', 36, 680),
      heading('Results', 36, 640),
      run('Left two is here.', 36, 620),
      run('Right starts here and', 312, 659),
      run('goes past the heading', 312, 646),
      run('on the left.', 312, 633),
    ]);
    expect(blocks.map((block) => block.text)).toEqual(['Methods', 'Left one is here.', 'Results', 'Left two is here.', 'Right starts here and goes past the heading on the left.']);
  });

  it('作者取自參考文獻的第一篇，首頁藏著的範本名字不算', () => {
    expect(article.authors).toBe('Michael Griesser, Szymon M. Drobniak, and Carel P. van Schaik');
  });

  it('頁首、頁尾、圖說、練習題都不收', () => {
    const text = JSON.stringify(article.blocks);
    for (const word of ['DECEMBER', 'resources', 'PARROT', 'Why do some birds have big', 'Parental provisioning']) expect(text).not.toContain(word);
  });

  it('字彙表變成單字和解釋', () => {
    expect(article.glossary).toEqual([
      { term: 'Brain', en: 'the organ that controls the body and lets an animal think.' },
      { term: 'Methyl group', en: 'a small molecule (—CH3).' },
    ]);
  });
});
