import { BANDS, TOPICS, type Band, type Card } from '../types';

/** 把 CSV 或 Anki 匯出的純文字變成單字卡。 */

type Field = Exclude<keyof Card, 'id' | 'pattern' | 'from' | 'pic' | 'root'> | 'tags';
type NewCard = Omit<Card, 'id'>;

const NAMES: Record<Field, string[]> = {
  word: ['word', 'words', 'vocabulary', 'vocab', 'term', 'front', 'english', 'expression', '單字', '单词', '生字', '英文', '正面', '字'],
  ipa: ['ipa', 'phonetic', 'phonetics', 'pronunciation', '音標', '音标', 'kk', '發音'],
  pos: ['pos', 'partofspeech', 'type', '詞性', '词性'],
  en: ['en', 'definition', 'englishdefinition', 'meaningen', '英文釋義', '英文解釋', '英英', '英文定義'],
  zh: ['zh', 'chinese', 'meaning', 'translation', 'back', '中文', '繁中釋義', '中文釋義', '中文意思', '中文解釋', '意思', '釋義', '解釋', '翻譯', '背面', '释义'],
  example: ['example', 'examples', 'sentence', 'examplesentence', '例句', '英文例句'],
  exampleZh: ['examplezh', 'exampletranslation', 'sentencetranslation', '例句翻譯', '例句中譯', '例句中文', '中譯'],
  collocations: ['collocations', 'collocation', '搭配詞', '搭配', '常見搭配'],
  synonyms: ['synonyms', 'synonym', '同義詞', '同義字', '近義詞'],
  topics: ['topics', 'topic', '主題', '雅思主題', '雅思主題標籤', '分類'],
  tags: ['tags', 'tag', '標籤'],
  band: ['band', 'level', '程度', '級分'],
};
const FIELD = new Map(Object.entries(NAMES).flatMap(([field, names]) => names.map((name) => [name, field as Field] as const)));
const fieldOf = (name: string) => FIELD.get(name.toLowerCase().replace(/[\s_\-()（）]/g, ''));

const SEPARATORS: Record<string, string> = { tab: '\t', comma: ',', semicolon: ';', pipe: '|', colon: ':', space: ' ' };
const WORD_MAX = 60;
const HAN = /\p{Script=Han}/u;

/** 台灣的 Excel 常把 CSV 存成 Big5。 */
export function decode(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('big5').decode(bytes);
  }
}

function parseRows(text: string, separator: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endCell = () => {
    row.push(cell);
    cell = '';
  };
  const endRow = () => {
    endCell();
    if (row.some((value) => value.trim())) rows.push(row);
    row = [];
  };
  for (let at = 0; at < text.length; at++) {
    const letter = text[at]!;
    if (quoted) {
      if (letter !== '"') cell += letter;
      else if (text[at + 1] === '"') cell += text[++at];
      else quoted = false;
    } else if (letter === '"' && cell === '') quoted = true;
    else if (letter === separator) endCell();
    else if (letter === '\n') endRow();
    else cell += letter;
  }
  endRow();
  return rows;
}

const ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
/** 只留文字。結果一律當純文字顯示，不會當網頁執行。 */
const clean = (value: string) =>
  value
    .replace(/\[(?:sound|anki):[^\]]*\]/g, '')
    .replace(/\{\{c\d+::(.*?)(?:::.*?)?\}\}/gs, '$1')
    .replace(/<(?:br|\/?div|\/?p|\/?li)\b[^>]*>/gi, '\n')
    .replace(/<\/?[a-z!][^>]*>/gi, '')
    .replace(/&(?:#(\d{1,6})|([a-z]+));/gi, (all, code: string | undefined, name: string | undefined) => (code ? String.fromCodePoint(Number(code)) : (ENTITIES[name!.toLowerCase()] ?? all)))
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n[\s]*/g, '\n')
    .trim();

/** 沒有欄位名稱：看每一欄大多長什麼樣子。 */
function guess(rows: readonly string[][]): (Field | undefined)[] {
  const sample = rows.slice(0, 200);
  const width = Math.max(0, ...sample.map((row) => row.length));
  const share = (column: number, test: (value: string, row: readonly string[]) => boolean) => {
    const filled = sample.filter((row) => row[column]);
    return filled.length === 0 ? 0 : filled.filter((row) => test(row[column]!, row)).length / filled.length;
  };
  const fields: (Field | undefined)[] = Array.from({ length: width });
  const take = (field: Field, test: (value: string, row: readonly string[]) => boolean) => {
    if (fields.includes(field)) return;
    const column = fields.findIndex((known, index) => !known && share(index, test) > 0.5);
    if (column >= 0) fields[column] = field;
  };
  const words = (value: string) => value.split(/\s+/).length;
  take('ipa', (value) => /^[/[].+[/\]]$/.test(value));
  take('pos', (value) => /^(?:n|v|vt|vi|adj|adv|prep|conj|phr|noun|verb|adjective|adverb)\.?$/i.test(value));
  take('word', (value) => !HAN.test(value) && /\p{L}/u.test(value) && words(value) <= 3);
  take('word', (value) => !HAN.test(value) && /\p{L}/u.test(value) && value.length <= WORD_MAX);
  take('zh', (value) => HAN.test(value));
  const word = fields.indexOf('word');
  // 例句裡會有這個字（字尾可能變化），所以只比前幾個字母
  take('example', (value, row) => !HAN.test(value) && words(value) >= 4 && value.toLowerCase().includes((row[word] ?? '').toLowerCase().slice(0, 5)));
  take('en', (value) => !HAN.test(value) && /\p{L}/u.test(value));
  take('exampleZh', (value) => HAN.test(value));
  return fields;
}

const listOf = (value: string) => [...new Set(value.split(/[;；、,，|\n]/).map((item) => item.trim()).filter(Boolean))];

function bandOf(value: string): Band | null {
  const number = Math.floor(Number(/\d+(?:\.\d+)?/.exec(value)?.[0]));
  return BANDS.find((band) => band === number) ?? null;
}

export interface Imported {
  cards: NewCard[];
  /** 沒有單字、沒有意思，或在檔案裡重複的列數。 */
  skipped: number;
}

export function parseWords(input: string, fileName: string): Imported {
  let text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const header = new Map<string, string>();
  for (let match; (match = /^#([a-z ]+):(.*)(?:\n|$)/i.exec(text)); text = text.slice(match[0].length)) header.set(match[1]!.toLowerCase(), match[2]!);

  const named = header.get('separator') ?? '';
  const first = text.split('\n', 1)[0]!;
  const count = (separator: string) => first.split(separator).length;
  const separator = SEPARATORS[named.toLowerCase()] ?? (named.length === 1 ? named : ['\t', ',', ';'].reduce((best, next) => (count(next) > count(best) ? next : best)));
  const rows = parseRows(text, separator).map((row) => row.map(clean));

  const columns = header.has('columns') ? header.get('columns')!.split(separator) : rows[0] ?? [];
  const titles = columns.map(fieldOf);
  let fields: (Field | undefined)[];
  if (titles.includes('word') && columns.length > 1) {
    fields = titles;
    if (!header.has('columns')) rows.shift();
  } else fields = guess(rows);
  const tags = Number(header.get('tags column')) - 1;
  if (tags >= 0) fields[tags] = 'tags';

  const from = { title: fileName.replace(/\.[^.]+$/, '') || '匯入' };
  const cards = new Map<string, NewCard>();
  for (const row of rows) {
    const get = (field: Field) => (fields.includes(field) ? (row[fields.indexOf(field)] ?? '') : '');
    const word = get('word').replace(/\s+/g, ' ');
    let zh = get('zh');
    let en = get('en');
    // 「背面」「意思」那欄也可能寫英文
    if (zh && !HAN.test(zh) && !en) [zh, en] = ['', zh];
    const id = word.toLowerCase();
    if (!/\p{L}/u.test(word) || word.length > WORD_MAX || (!zh && !en) || cards.has(id)) continue;
    // Anki 的標籤什麼都有，只留雅思主題
    const topics = [...listOf(get('topics')), ...get('tags').split(/\s+|::/).filter((tag) => (TOPICS as readonly string[]).includes(tag))];
    cards.set(id, {
      word, ipa: get('ipa'), pos: get('pos'), en, zh, example: get('example'), exampleZh: get('exampleZh'),
      collocations: listOf(get('collocations')), synonyms: listOf(get('synonyms')), topics: [...new Set(topics)], band: bandOf(get('band')), from,
    });
  }
  return { cards: [...cards.values()], skipped: rows.length - cards.size };
}
