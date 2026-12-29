import type { Term } from '../../src/library/types.ts';
import { levelOf } from '../../src/library/words.ts';
import type { Block } from '../../src/read/epub.ts';
import { day, jsonLd, parse } from './html.ts';
import { pdfRuns, type Run } from './pdf.ts';
import type { Source } from './source.ts';
import { tidy } from './text.ts';

/** 兩欄的分界。 */
const GUTTER = 300;
/** 這幾個標題底下整頁寬，不分欄，也不是內文。 */
const GLOSSARY = /glossary|key terms/i;
const REFERENCES = /^references?$/i;
const EXTRA = /check your understanding|acknowledg|resources|activit/i;

interface Line {
  text: string;
  x: number;
  y: number;
  size: number;
  /** 行首粗體字的長度，字彙表用它分出單字。 */
  lead: number;
}

const byText = (a: Run, b: Run) => b.text.length - a.text.length;

/** 同一行的幾段字接起來，中間有空隙就補一個空格。 */
function toLine(runs: Run[]): Line {
  runs.sort((a, b) => a.x - b.x);
  let text = '';
  let end = 0;
  let lead = 0;
  let leading = true;
  for (const run of runs) {
    if (text && run.x - end > 1 && !/\s$/.test(text) && !/^[\s.,;:!?)]/.test(run.text)) text += ' ';
    text += run.text;
    end = run.x + run.width;
    leading &&= run.bold;
    if (leading) lead = text.trimEnd().length;
  }
  const { x, y, size } = runs[0]!;
  return { text: text.trim(), x, y, size, lead };
}

/** 由上往下排成一行一行。 */
function toLines(runs: readonly Run[]): Line[] {
  const groups: Run[][] = [];
  for (const run of [...runs].sort((a, b) => b.y - a.y)) {
    const last = groups.at(-1);
    if (last && last[0]!.y - run.y < 4) last.push(run);
    else groups.push([run]);
  }
  return groups.map(toLine);
}

/** 接上下一行；行尾的連字號如果只是斷行就拿掉。 */
function join(text: string, next: string): string {
  if (!/[a-z]-$/.test(text)) return `${text} ${next}`;
  const head = /[A-Za-z]+-$/.exec(text)![0].slice(0, -1);
  const tail = /^[a-z]+/.exec(next)?.[0] ?? '';
  return tail && levelOf(head + tail) ? text.slice(0, -1) + next : text + next;
}

function mode(numbers: readonly { value: number; weight: number }[]): number {
  const count = new Map<number, number>();
  for (const { value, weight } of numbers) count.set(value, (count.get(value) ?? 0) + weight);
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
}

function readGlossary(lines: readonly Line[]): Term[] {
  const terms: { text: string; lead: number }[] = [];
  for (const line of lines) {
    if (line.lead && /^\s*[–—:-]/.test(line.text.slice(line.lead))) terms.push({ text: line.text, lead: line.lead });
    else if (terms.length) terms.at(-1)!.text = join(terms.at(-1)!.text, line.text);
  }
  return terms.map(({ text, lead }) => ({ term: text.slice(0, lead).trim(), en: text.slice(lead).replace(/^\s*[–—:-]\s*/, '') }));
}

const ABBREVIATION = /(?:\b(?:e\.g|i\.e|vs|etc|cf|al|figs?|no|dr|mrs?|ms|approx)\.|\b[A-Z]\.)\s$/i;

/** 有些 PDF 的字型把句首大寫畫成小寫字母，取出來變成 so we asked。 */
function capitalize(text: string): string {
  return text.replace(/(^|[.!?]["”]?\s)([a-z])/g, (match, before: string, letter: string, offset: number) =>
    ABBREVIATION.test(text.slice(0, offset + before.length)) ? match : before + letter.toUpperCase());
}

/** 整理文字，並拿掉夾在內文裡的圖中標籤：沒有句尾標點，或是連續好幾行都很短。 */
function tidyBlocks(blocks: readonly Block[]): Block[] {
  const list = blocks.map((block) => ({ ...block, text: capitalize(tidy(block.text)) }));
  const isShort = (block: Block | undefined) => block?.kind === 'text' && block.text.split(' ').length < 9;
  return list.filter((block, index) => {
    if (block.kind === 'heading') return true;
    if (!/[.!?:;)”"]$/.test(block.text)) return false;
    return !(isShort(block) && (isShort(list[index - 1]) || isShort(list[index + 1])));
  });
}

/** 一篇 Science Journal for Kids 的 PDF 變成段落和字彙表。 */
export function readSjk(all: readonly Run[]): { authors: string; blocks: Block[]; glossary: Term[] } {
  const runs = all.filter((run) => run.y > 40 && run.y < 735);
  const columns = runs.filter((run) => run.size > 9.5 && run.size < 11.6);
  const size = mode(columns.map((run) => ({ value: Math.round(run.size * 10) / 10, weight: run.text.length })));
  const family = columns.filter((run) => Math.abs(run.size - size) < 0.1).sort(byText)[0]?.family;
  const isBody = (run: Run) => run.family === family && run.size > size - 0.15 && run.size < size + 0.45;

  const blocks: Block[] = [];
  const glossary: Term[] = [];
  let authors = '';
  let previous: (Line & { place: string }) | undefined;

  const add = (line: Line, place: string, spacing: number) => {
    if (line.size > 19) {
      blocks.push({ kind: 'heading', text: line.text });
      previous = undefined;
      return;
    }
    const last = blocks.at(-1);
    const flows = previous && (previous.place === place ? previous.y - line.y < spacing * 1.3 : !/[.!?:)”"]$/.test(previous.text));
    if (flows && last) last.text = join(last.text, line.text);
    else blocks.push({ kind: 'text', text: line.text });
    previous = { ...line, place };
  };

  for (const page of new Set(runs.map((run) => run.page))) {
    const here = runs.filter((run) => run.page === page);
    const marks = toLines(here.filter((run) => run.bold && run.size > 12.5 && run.size < 25)).filter(({ text }) => GLOSSARY.test(text) || REFERENCES.test(text) || EXTRA.test(text));
    marks.forEach((mark, index) => {
      const lines = toLines(here.filter((run) => run.y < mark.y - 5 && run.y > (marks[index + 1]?.y ?? 0) + 5 && run.size > 8.5));
      if (GLOSSARY.test(mark.text)) glossary.push(...readGlossary(lines));
      if (REFERENCES.test(mark.text)) authors ||= /^(.{3,300}?)\s*\((?:19|20)\d\d\)/.exec(lines.map((line) => line.text).join(' '))?.[1] ?? '';
    });

    const floor = marks[0]?.y ?? 0;
    const text = here.filter((run) => run.y > floor && (isBody(run) || (run.bold && run.size > 19 && run.size < 25)));
    const left = toLines(text.filter((run) => run.x < GUTTER));
    const right = toLines(text.filter((run) => run.x >= GUTTER));
    const gap = [left, right].flatMap((lines) => lines.slice(1).map((line, index) => Math.round(lines[index]!.y - line.y))).filter((value) => value > 8 && value < 17);
    const spacing = mode(gap.map((value) => ({ value, weight: 1 }))) || 13;
    // 左欄的標題通常把整頁切成上下兩節；右欄的字若連著經過標題旁邊，就沒有切開。
    const cuts = left.filter(({ size: height, y }) => height > 19 && !right.some((line, index) => index > 0 && right[index - 1]!.y > y && line.y <= y && right[index - 1]!.y - line.y < spacing * 1.6)).map(({ y }) => y + 10);
    [...cuts, 0].forEach((bottom, index) => {
      const top = cuts[index - 1] ?? Infinity;
      for (const [name, lines] of [['左', left], ['右', right]] as const) {
        for (const line of lines) if (line.y < top && line.y >= bottom) add(line, `${page}-${index}-${name}`, spacing);
      }
    });
  }
  return {
    authors: tidy(authors).replace(/[\s.,]+$/, ''),
    blocks: tidyBlocks(blocks),
    glossary: glossary.map(({ term, en }) => ({ term: tidy(term), en: tidy(en) })),
  };
}

const API = 'https://www.sciencejournalforkids.org/wp-json/wp/v2/posts';

export const sjk: Source = {
  /** 他們 2026 年的 AI 規定說 AI 會協助擬稿，所以只收 2022 年以前的。 */
  async list(get) {
    const refs = [];
    for (let page = 1; page <= 9; page++) {
      const posts = JSON.parse(String(await get(`${API}?before=2023-01-01T00:00:00&per_page=100&page=${page}&_fields=id,link`))) as { id: number; link: string }[];
      refs.push(...posts.map(({ id, link }) => ({ id: `sjk-${id}`, url: link })));
      if (posts.length < 100) break;
    }
    return refs;
  },
  async read({ url }, get) {
    const page = parse(await get(url));
    const files = [...page.querySelectorAll('a[href$=".pdf"]')].map((link) => link.getAttribute('href')!).filter((href) => href.includes('sciencejournalforkids.org/'));
    // 有些文章出兩種難度，拿簡單的那份
    const file = files.find((href) => /_lower_level\.pdf$/i.test(href)) ?? files.find((href) => /_article(?:_ms|_hs)?\.pdf$/i.test(href));
    if (!file) return null;
    const title = page.querySelector('meta[property="og:title"]')?.getAttribute('content') ?? '';
    const date = page.querySelector('meta[property="article:published_time"]')?.getAttribute('content') ?? JSON.stringify(jsonLd(page)).match(/"datePublished":"([^"]+)/)?.[1] ?? '';
    return { title: tidy(title.replace(/\s+[-–|]\s+Science Journal for Kids.*$/, '')), date: day(date), url, ...readSjk(await pdfRuns(new Uint8Array(await get(file)))) };
  },
};
