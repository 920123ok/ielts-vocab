import { strFromU8, unzipSync } from 'fflate';
import { htmlBlocks, ImportError, parseEpub, type Block, type Book, type Chapter } from './epub';
import { parsePasted } from './text';

/** 選檔案時列出來的種類。 */
export const READABLE = '.epub,.pdf,.docx,.odt,.pptx,.txt,.md,.html,.htm,image/*';
export const isPicture = (file: File) => file.type.startsWith('image/') || /\.(jpe?g|png|webp|avif|gif|bmp|heic|heif)$/i.test(file.name);
/** 認好的頁先存起來，中斷後不必從頭來。 */
export interface Pages {
  get(index: number): string[] | undefined;
  put(index: number, texts: string[]): Promise<void>;
  total(count: number): Promise<void>;
}

const nameOf = (file: File) => file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();

export function fromText(input: string): Book {
  const { title, blocks } = parsePasted(input);
  if (blocks.length === 0) throw new ImportError('empty');
  return { title, author: '', chapters: [{ title, blocks }] };
}

function fromBlocks(file: File, blocks: Block[]): Book {
  if (blocks.length === 0) throw new ImportError('empty');
  const title = blocks[0]!.kind === 'heading' ? blocks[0]!.text : nameOf(file);
  return { title, author: '', chapters: [{ title, blocks }] };
}

const paragraphs = (texts: readonly string[]): Block[] => texts.map((text) => ({ kind: 'text', text }));

const PER_CHAPTER = 10;
async function fromPdf(file: File, saved: Pages): Promise<Book> {
  const { openPdf, readWords, isLocked, renderPage } = await import('../exam/pdf').catch(() => { throw new ImportError('offline'); });
  const { paragraphsOf } = await import('./pages');
  const pdf = await openPdf(file).catch((error: unknown) => { throw new ImportError(isLocked(error) ? 'password' : 'invalid'); });
  const words = [];
  for (let page = 1; page <= pdf.numPages; page++) words.push(await readWords(pdf, page));
  const pages = paragraphsOf(words);
  // 掃描的頁面沒有字，改用看圖認字
  const scanned = pages.flatMap((texts, index) => (texts.length ? [] : [index]));
  if (scanned.length) await saved.total(scanned.length);
  for (const index of scanned) {
    let texts = saved.get(index);
    if (!texts) {
      const { readPicture } = await import('./ocr').catch(() => { throw new ImportError('offline'); });
      texts = await readPicture(await renderPage(pdf, index + 1));
      await saved.put(index, texts);
    }
    pages[index]!.push(...texts);
  }
  if (pages.every((texts) => texts.length === 0)) throw new ImportError('empty');
  const title = nameOf(file);
  const chapters: Chapter[] = [];
  for (let from = 0; from < pages.length; from += PER_CHAPTER) {
    const blocks = paragraphs(pages.slice(from, from + PER_CHAPTER).flat());
    if (blocks.length) chapters.push({ title: pages.length > PER_CHAPTER ? `第 ${from + 1}–${Math.min(from + PER_CHAPTER, pages.length)} 頁` : title, blocks });
  }
  return { title, author: '', chapters };
}

const xml = (data: Uint8Array) => new DOMParser().parseFromString(strFromU8(data), 'application/xml');
const nodes = (root: Document | Element, name: string) => [...root.getElementsByTagNameNS('*', name)];

/** OpenDocument 和 PowerPoint 都是一包 XML。 */
async function fromZip(file: File, wanted: RegExp): Promise<Book> {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: ({ name }) => wanted.test(name) });
  } catch {
    throw new ImportError('invalid');
  }
  const order = Object.keys(files).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const blocks = order.flatMap((name) => {
    const page = xml(files[name]!);
    const slides = name.startsWith('ppt/');
    const lines = slides ? nodes(page, 'p') : [...page.querySelectorAll('*')].filter(({ localName }) => localName === 'h' || localName === 'p');
    return lines.map((line): Block => ({ kind: line.localName === 'h' ? 'heading' : 'text', text: (slides ? nodes(line, 't').map((run) => run.textContent).join('') : line.textContent ?? '').replace(/\s+/g, ' ').trim() }));
  }).filter(({ text }) => text);
  return fromBlocks(file, blocks);
}

export async function readPictures(files: readonly File[], saved: Pages): Promise<string> {
  const { readPicture, toCanvas } = await import('./ocr').catch(() => { throw new ImportError('offline'); });
  const texts: string[] = [];
  await saved.total(files.length);
  for (const [index, file] of files.entries()) {
    const page = saved.get(index) ?? (await readPicture(await toCanvas(file)));
    if (!saved.get(index)) await saved.put(index, page);
    texts.push(...page);
  }
  if (texts.length === 0) throw new ImportError('empty');
  return texts.join('\n\n');
}

/** 照片以外的檔案都變成一本書。 */
export async function readFile(file: File, saved: Pages): Promise<Book> {
  const kind = /\.([^.]+)$/.exec(file.name)?.[1]?.toLowerCase() ?? '';
  if (kind === 'epub' || file.type === 'application/epub+zip') return parseEpub(new Uint8Array(await file.arrayBuffer()));
  if (kind === 'pdf' || file.type === 'application/pdf') return fromPdf(file, saved);
  if (kind === 'docx') {
    const { default: mammoth } = await import('mammoth').catch(() => { throw new ImportError('offline'); });
    const { value } = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() }).catch(() => { throw new ImportError('invalid'); });
    return fromBlocks(file, htmlBlocks(value));
  }
  if (kind === 'odt') return fromZip(file, /^content\.xml$/);
  if (kind === 'pptx') return fromZip(file, /^ppt\/slides\/slide\d+\.xml$/);
  if (/^html?$/.test(kind)) return fromBlocks(file, htmlBlocks(await file.text()));
  if (kind === 'md') return fromText((await file.text()).replace(/^#+\s*(.+)$/gm, '\n$1\n').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/(\*\*|__|`)(.+?)\1/g, '$2'));
  if (kind === 'txt' || file.type.startsWith('text/')) return fromText(await file.text());
  throw new ImportError('kind');
}

/** 一個或多個檔案變成純文字，寫作用。 */
export async function readAsText(files: readonly File[], saved: Pages): Promise<string> {
  if (files.every(isPicture)) return readPictures(files, saved);
  const { chapters } = await readFile(files[0]!, saved);
  return chapters.flatMap(({ blocks }) => blocks.map(({ text }) => text)).join('\n\n');
}
