import { strFromU8, unzipSync } from 'fflate';

export interface Block {
  kind: 'heading' | 'text';
  text: string;
  /** 有人翻譯好的中文，文章庫的雙語文章才有。 */
  zh?: string;
}
export interface Chapter {
  title: string;
  blocks: Block[];
}
export interface Book {
  title: string;
  author: string;
  chapters: Chapter[];
}

export type ImportFailure = 'invalid' | 'kind' | 'locked' | 'password' | 'photo' | 'empty' | 'offline';

export class ImportError extends Error {
  readonly reason: ImportFailure;
  constructor(reason: ImportFailure) {
    super(reason);
    this.reason = reason;
  }
}

/** 這兩種只混淆字型，內文可以讀。 */
const FONT_ONLY = ['http://www.idpf.org/2008/embedding', 'http://ns.adobe.com/pdf/enc#RC'];
const HEADING = /^h[1-6]$/;
const BLOCK = 'h1,h2,h3,h4,h5,h6,p,div,li,blockquote,section,article,dt,dd,pre,td,th,figcaption';

const all = (root: Document | Element, name: string) => [...root.getElementsByTagNameNS('*', name)];
const clean = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();

function parseXml(text: string): Document {
  return new DOMParser().parseFromString(text, 'application/xml');
}

/** 正常的 EPUB 是 XHTML；格式有錯時改用 HTML 規則讀，能救多少算多少。 */
function parsePage(text: string): Document {
  const strict = new DOMParser().parseFromString(text, 'application/xhtml+xml');
  return strict.getElementsByTagName('parsererror').length > 0 ? new DOMParser().parseFromString(text, 'text/html') : strict;
}

/** 以 from 所在的資料夾為準，把相對路徑轉成壓縮檔裡的路徑。 */
function resolve(from: string, href: string): string {
  const url = new URL(href, new URL(from.split('/').map(encodeURIComponent).join('/'), 'http://epub/'));
  return decodeURIComponent(url.pathname.slice(1));
}

/** 目錄的一項：指到哪個檔案的哪個錨點。沒有錨點就是檔案開頭。 */
interface TocEntry {
  id: string;
  title: string;
}

/** 讀出一個檔案的段落，並記下目錄每一項從第幾段開始。 */
function readBlocks(page: Document, toc: readonly TocEntry[]): { blocks: Block[]; starts: Map<number, string> } {
  const blocks: Block[] = [];
  const starts = new Map<number, string>();
  const body = all(page, 'body')[0];
  if (!body) return { blocks, starts };
  const anchors = new Map<Element, string>();
  for (const { id, title } of toc) {
    // 錨點找不到時當成檔案開頭
    const element = (id && page.getElementById(id)) || body;
    if (!anchors.has(element)) anchors.set(element, title);
  }
  const mark = (element: Element) => {
    const title = anchors.get(element);
    if (title !== undefined) starts.set(blocks.length, title);
  };
  const markInside = (element: Element) => {
    mark(element);
    if (anchors.size > 0) for (const child of element.querySelectorAll('[id]')) mark(child);
  };
  for (const node of body.querySelectorAll('script,style,rt,rp')) node.remove();
  // 註腳編號夾在句子裡會妨礙閱讀和朗讀；19th 這種沒有連結的上標要留著
  for (const sup of body.querySelectorAll('sup')) if (sup.closest('a') || sup.querySelector('a')) sup.remove();
  for (const link of body.querySelectorAll('a')) if (link.getAttribute('epub:type') === 'noteref') link.remove();
  for (const br of body.querySelectorAll('br')) br.replaceWith(' ');

  const visit = (element: Element) => {
    // 表格一列當一段；格子裡有標題或另一個表格時，表格是拿來排版的，照一般區塊讀
    if (element.localName === 'tr' && element.children.length > 1 && !element.querySelector('h1,h2,h3,h4,h5,h6,table')) {
      markInside(element);
      for (const inner of element.querySelectorAll(BLOCK)) inner.append(' ');
      const cells = [...element.children].map((cell) => clean(cell.textContent)).filter(Boolean);
      if (cells.length > 0) blocks.push({ kind: 'text', text: cells.join(' / ') });
      return;
    }
    if (element.querySelector(BLOCK)) {
      mark(element);
      // 區塊裡混著零散文字和子區塊時，兩者都要保留
      let loose = '';
      const flush = () => {
        if (clean(loose)) blocks.push({ kind: 'text', text: clean(loose) });
        loose = '';
      };
      for (const child of element.childNodes) {
        if (child.nodeType === 1 && ((child as Element).matches(BLOCK) || (child as Element).querySelector(BLOCK))) {
          flush();
          visit(child as Element);
        } else if (child.nodeType !== 8) {
          if (child.nodeType === 1) markInside(child as Element);
          loose += child.textContent;
        }
      }
      flush();
      return;
    }
    markInside(element);
    const text = clean(element.textContent);
    if (text) blocks.push({ kind: HEADING.test(element.localName) ? 'heading' : 'text', text });
  };
  visit(body);
  return { blocks, starts };
}

/** Word 和網頁檔用同一套規則分段。 */
export const htmlBlocks = (html: string): Block[] => readBlocks(new DOMParser().parseFromString(html, 'text/html'), []).blocks;

export function parseEpub(data: Uint8Array): Book {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(data, { filter: (file) => /\.(xml|opf|ncx|x?html?)$/i.test(file.name) });
  } catch {
    throw new ImportError('invalid');
  }
  const read = (path: string) => (files[path] ? strFromU8(files[path]) : undefined);

  const encryption = read('META-INF/encryption.xml');
  if (encryption) {
    const methods = all(parseXml(encryption), 'EncryptionMethod').map((method) => method.getAttribute('Algorithm') ?? '');
    if (methods.some((method) => !FONT_ONLY.includes(method))) throw new ImportError('locked');
  }

  const container = read('META-INF/container.xml');
  const opfPath = container && all(parseXml(container), 'rootfile')[0]?.getAttribute('full-path');
  const opf = opfPath && read(opfPath);
  if (!opfPath || !opf) throw new ImportError('invalid');
  const pack = parseXml(opf);

  const manifest = new Map(
    all(pack, 'item').map((item) => [
      item.getAttribute('id'),
      { path: resolve(opfPath, item.getAttribute('href') ?? ''), isNav: /\bnav\b/.test(item.getAttribute('properties') ?? '') },
    ]),
  );

  // 目錄：EPUB 3 用 nav，EPUB 2 用 toc.ncx，以檔案分組
  const toc = new Map<string, TocEntry[]>();
  const addTitle = (from: string, href: string | null | undefined, title: string) => {
    if (!href || !title) return;
    const [file = '', id = ''] = href.split('#');
    const path = resolve(from, file);
    toc.set(path, [...(toc.get(path) ?? []), { id: decodeURIComponent(id), title }]);
  };
  const nav = [...manifest.values()].find((item) => item.isNav)?.path;
  const navText = nav && read(nav);
  if (nav && navText) {
    // 同一頁常有紙本頁碼清單，只取目錄那份
    const lists = all(parsePage(navText), 'nav');
    const contents = lists.find((list) => list.getAttribute('epub:type') === 'toc') ?? lists[0];
    for (const link of contents ? all(contents, 'a') : []) addTitle(nav, link.getAttribute('href'), clean(link.textContent));
  }
  const ncx = Object.keys(files).find((path) => path.endsWith('.ncx'));
  if (ncx && toc.size === 0) {
    for (const point of all(parseXml(read(ncx)!), 'navPoint')) {
      addTitle(ncx, all(point, 'content')[0]?.getAttribute('src'), clean(all(point, 'text')[0]?.textContent));
    }
  }

  const chapters: Chapter[] = [];
  for (const ref of all(pack, 'itemref')) {
    const item = manifest.get(ref.getAttribute('idref'));
    const text = item && !item.isNav ? read(item.path) : undefined;
    if (!item || !text) continue;
    const entries = toc.get(item.path) ?? [];
    const { blocks, starts } = readBlocks(parsePage(text), entries);
    if (blocks.length === 0) continue;

    // 目錄沒指到檔案開頭時，開頭接著上一章；有自己的標題或前面沒有章節，就自成一章
    const previous = chapters.at(-1);
    if (!starts.has(0)) {
      const own = blocks[0]!.kind === 'heading' || entries.length === 0 || !previous;
      const end = Math.min(...starts.keys(), blocks.length);
      if (own) starts.set(0, blocks.slice(0, end).find((block) => block.kind === 'heading')?.text ?? `第 ${chapters.length + 1} 節`);
      else previous.blocks.push(...blocks.slice(0, end));
    }
    const cuts = [...starts.keys()].filter((at) => at < blocks.length).sort((a, b) => a - b);
    let carried: Block[] = [];
    cuts.forEach((from, index) => {
      const part = [...carried, ...blocks.slice(from, cuts[index + 1])];
      // 「第一部」這種只有標題的，併進後面那章
      carried = index < cuts.length - 1 && part.every((block) => block.kind === 'heading') ? part : [];
      if (carried.length === 0) chapters.push({ title: starts.get(from)!, blocks: part });
    });
  }
  if (chapters.length === 0) throw new ImportError('empty');

  return {
    title: clean(all(pack, 'title')[0]?.textContent) || '沒有書名',
    author: all(pack, 'creator').map((creator) => clean(creator.textContent)).filter(Boolean).join('、'),
    chapters,
  };
}
