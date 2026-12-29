import { expect, it } from 'vitest';
import { decode, parseWords } from '../src/lib/import';

const bytes = (...list: number[]) => new Uint8Array(list);

it('CSV：第一列是欄位名稱，中英文都認得，順序不拘', () => {
  const { cards, skipped } = parseWords('中文,單字,例句,主題,Band,同義詞\n減輕,mitigate,"We can mitigate it, slowly.",環境;健康,7,"ease; reduce"\n', '我的單字.csv');
  expect(skipped).toBe(0);
  expect(cards).toEqual([{
    word: 'mitigate', ipa: '', pos: '', en: '', zh: '減輕', example: 'We can mitigate it, slowly.', exampleZh: '', collocations: [], synonyms: ['ease', 'reduce'], topics: ['環境', '健康'], band: 7, from: { title: '我的單字' },
  }]);
});

it('CSV：引號裡可以有逗號、換行和兩個引號', () => {
  const { cards } = parseWords('word,en,zh\r\nsay,"to speak, or\nto ""tell""",說\r\n', 'a.csv');
  expect(cards[0]).toMatchObject({ word: 'say', en: 'to speak, or\nto "tell"', zh: '說' });
});

it('Anki 純文字：看檔頭的分隔符號和標籤欄，去掉網頁標籤、聲音和挖空記號', () => {
  const text = '#separator:tab\n#html:true\n#tags column:4\nabate\t<b>減弱</b>&nbsp;[sound:a.mp3]\t"The storm will {{c1::abate::a…}} soon<br>I hope &amp; pray."\tleech 環境\n';
  const { cards } = parseWords(text, 'deck.txt');
  expect(cards[0]).toMatchObject({ word: 'abate', zh: '減弱', example: 'The storm will abate soon\nI hope & pray.', topics: ['環境'] });
});

it('Anki 有寫欄位名稱就照欄位名稱', () => {
  const { cards } = parseWords('#separator:Semicolon\n#columns:Back;Front;Notes\n減弱;abate;別理我\n', 'd.txt');
  expect(cards[0]).toMatchObject({ word: 'abate', zh: '減弱' });
});

it('沒有欄位名稱時，看內容猜哪一欄是什麼', () => {
  const { cards } = parseWords('減輕\tmitigate\t/ˈmɪtɪɡeɪt/\tPlanting trees can mitigate the damage.\tto make less serious\n惡化\tdeteriorate\t/dɪˈtɪəriəreɪt/\tThings began to deteriorate after lunch.\tto become worse\n', 'x.txt');
  expect(cards.map(({ word }) => word)).toEqual(['mitigate', 'deteriorate']);
  expect(cards[0]).toMatchObject({ zh: '減輕', ipa: '/ˈmɪtɪɡeɪt/', example: 'Planting trees can mitigate the damage.', en: 'to make less serious' });
});

it('沒有單字、沒有意思、整句當單字、重複的字都略過並算出數量', () => {
  const { cards, skipped } = parseWords(`word,zh\nabate,減弱\nABATE,又一次\n,空\nnone,\n${'very '.repeat(30)}long,長\n\n`, 'a.csv');
  expect(cards.map(({ word }) => word)).toEqual(['abate']);
  expect(skipped).toBe(4);
});

it('程度只收 5 到 8，6.5 算 6', () => {
  const { cards } = parseWords('word,zh,band\na1x,甲,6.5\nb1x,乙,Band 8\nc1x,丙,99\n', 'a.csv');
  expect(cards.map(({ band }) => band)).toEqual([6, 8, null]);
});

it('空檔和看不懂的檔案沒有卡片', () => {
  expect(parseWords('', 'a.csv').cards).toEqual([]);
  expect(parseWords('只有中文\n沒有英文', 'a.csv').cards).toEqual([]);
});

it('Excel 存的 Big5 和 UTF-16 也讀得懂', () => {
  expect(decode(bytes(0xef, 0xbb, 0xbf, 0x61))).toBe('a');
  expect(decode(bytes(0xa4, 0xa4, 0xa4, 0xe5))).toBe('中文');
  expect(decode(bytes(0xff, 0xfe, 0x2d, 0x4e))).toBe('中');
});
