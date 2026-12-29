// @vitest-environment jsdom
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { ImportError, parseEpub } from '../src/read/epub';

const CONTAINER = `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`;
const page = (body: string) => `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>x</title><style>p{color:red}</style></head><body>${body}</body></html>`;
const LONG = 'The sea was calm that morning, and nobody on the harbour wall expected the ships.';

function book(extra: Record<string, string> = {}, spine = '<itemref idref="c1"/><itemref idref="c2"/>') {
  const files: Record<string, string> = {
    mimetype: 'application/epub+zip',
    'META-INF/container.xml': CONTAINER,
    'OEBPS/content.opf': `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>The Harbour &amp; the Sea</dc:title><dc:creator>A. Writer</dc:creator></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="c1" href="text/one%20a.xhtml" media-type="application/xhtml+xml"/><item id="c2" href="text/two.xhtml" media-type="application/xhtml+xml"/></manifest><spine>${spine}</spine></package>`,
    'OEBPS/nav.xhtml': page('<nav xmlns:epub="http://www.idpf.org/2007/ops" epub:type="toc"><ol><li><a href="text/one%20a.xhtml#top">Prologue</a></li><li><a href="text/two.xhtml">Chapter 1: Ships</a></li></ol></nav>'),
    'OEBPS/text/one a.xhtml': page(`<h1>PROLOGUE</h1><p>${LONG}</p><p>Second   line\n wraps<sup><a href="#n1">1</a></sup> here.</p><p> </p>`),
    'OEBPS/text/two.xhtml': page(`<section><h2>Ships</h2><div>${LONG}</div><blockquote><p>A quoted letter.</p></blockquote><ul><li>First item</li></ul></section>`),
    ...extra,
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));
}

describe('parseEpub', () => {
  it('讀出書名、作者和依閱讀順序排列的章節', () => {
    const parsed = parseEpub(book());
    expect(parsed).toMatchObject({ title: 'The Harbour & the Sea', author: 'A. Writer' });
    expect(parsed.chapters.map((c) => c.title)).toEqual(['Prologue', 'Chapter 1: Ships']);
  });
  it('段落合併空白，拿掉註腳編號和空段落', () => {
    expect(parseEpub(book()).chapters[0]!.blocks).toEqual([
      { kind: 'heading', text: 'PROLOGUE' },
      { kind: 'text', text: LONG },
      { kind: 'text', text: 'Second line wraps here.' },
    ]);
  });
  it('保留 19th 這種上標，只刪註腳連結', () => {
    const text = `<p>In the 19<sup>th</sup> century<a href="#n2"><sup>2</sup></a> trade grew.<a epub:type="noteref" xmlns:epub="http://www.idpf.org/2007/ops" href="#n3">3</a></p>`;
    expect(parseEpub(book({ 'OEBPS/text/one a.xhtml': page(text) })).chapters[0]!.blocks[0]!.text).toBe('In the 19th century trade grew.');
  });
  it('div、引文和清單裡的文字不遺漏、不重複', () => {
    expect(parseEpub(book()).chapters[1]!.blocks.map((b) => b.text)).toEqual(['Ships', LONG, 'A quoted letter.', 'First item']);
  });
  it('表格一列算一段，格子裡的多段文字不黏在一起', () => {
    const table = '<table><tr><th>Region</th><th>Result</th></tr><tr><td><p>Assyria</p></td><td><p>Recovered.</p><p>Later grew.</p></td></tr><tr><td>Empty</td><td> </td></tr></table>';
    expect(parseEpub(book({ 'OEBPS/text/one a.xhtml': page(table) })).chapters[0]!.blocks.map((b) => b.text)).toEqual([
      'Region / Result',
      'Assyria / Recovered. Later grew.',
      'Empty',
    ]);
  });
  it('拿表格排版的書，格子裡的標題和段落照常分開', () => {
    const layout = '<table><tr><td>1</td><td><h2>One</h2><p>First.</p><p>Second.</p></td></tr></table><table><tr><td><p>Third.</p><p>Fourth.</p></td></tr></table>';
    expect(parseEpub(book({ 'OEBPS/text/one a.xhtml': page(layout) })).chapters[0]!.blocks.map((b) => b.text)).toEqual(['1', 'One', 'First.', 'Second.', 'Third.', 'Fourth.']);
  });
  it('沒有正文的頁面（例如封面圖）不算一章', () => {
    const cover = book({ 'OEBPS/text/one a.xhtml': page('<img src="cover.jpg" alt=""/>') });
    expect(parseEpub(cover).chapters.map((c) => c.title)).toEqual(['Chapter 1: Ships']);
  });
  describe('好幾章放在同一個檔案', () => {
    const toc = (links: string) => page(`<nav><ol>${links}</ol></nav>`);
    const link = (href: string, title: string) => `<li><a href="text/${href}">${title}</a></li>`;
    it('照目錄的錨點切開，錨點在空標籤或段落裡都可以', () => {
      const parsed = parseEpub(
        book({
          'OEBPS/nav.xhtml': toc(link('one%20a.xhtml', 'Preface') + link('one%20a.xhtml#c1', 'Chapter I') + link('one%20a.xhtml#c2', 'Chapter II') + link('two.xhtml', 'Notes')),
          'OEBPS/text/one a.xhtml': page('<p>Before.</p><div><a id="c1"></a><h2>I</h2><p>First.</p></div><div><h2><span id="c2">II</span></h2><p>Second.</p></div>'),
        }),
      );
      expect(parsed.chapters.map((c) => [c.title, c.blocks.map((b) => b.text).join(' ')]).slice(0, 3)).toEqual([
        ['Preface', 'Before.'],
        ['Chapter I', 'I First.'],
        ['Chapter II', 'II Second.'],
      ]);
      expect(parsed.chapters).toHaveLength(4);
    });
    it('不把紙本頁碼清單當成目錄', () => {
      const nav = page(
        `<nav xmlns:epub="http://www.idpf.org/2007/ops" epub:type="page-list"><ol>${link('one%20a.xhtml#p2', '2')}</ol></nav><nav xmlns:epub="http://www.idpf.org/2007/ops" epub:type="toc"><ol>${link('one%20a.xhtml', 'Chapter I')}${link('two.xhtml', 'Chapter II')}</ol></nav>`,
      );
      const text = page('<p>First.</p><p id="p2">More.</p>');
      expect(parseEpub(book({ 'OEBPS/nav.xhtml': nav, 'OEBPS/text/one a.xhtml': text })).chapters.map((c) => c.title)).toEqual(['Chapter I', 'Chapter II']);
    });
    it('檔案開頭接著上一章時，併回上一章', () => {
      const parsed = parseEpub(
        book({
          'OEBPS/nav.xhtml': toc(link('one%20a.xhtml', 'Chapter I') + link('two.xhtml#c2', 'Chapter II')),
          'OEBPS/text/one a.xhtml': page('<p>First.</p>'),
          'OEBPS/text/two.xhtml': page('<p>Still first.</p><h2 id="c2">II</h2><p>Second.</p>'),
        }),
      );
      expect(parsed.chapters.map((c) => c.blocks.map((b) => b.text).join(' '))).toEqual(['First. Still first.', 'II Second.']);
    });
    it('「第一部」這種只有標題的，併進後面那章', () => {
      const parsed = parseEpub(
        book({
          'OEBPS/nav.xhtml': toc(link('one%20a.xhtml#p1', 'Part One') + link('one%20a.xhtml#c1', 'Chapter I') + link('two.xhtml', 'Chapter II')),
          'OEBPS/text/one a.xhtml': page('<h1 id="p1">Part One</h1><h2 id="c1">I</h2><p>First.</p>'),
        }),
      );
      expect(parsed.chapters.map((c) => c.title)).toEqual(['Chapter I', 'Chapter II']);
      expect(parsed.chapters[0]!.blocks.map((b) => b.text)).toEqual(['Part One', 'I', 'First.']);
    });
  });
  it('讀得懂 EPUB 2 的 toc.ncx 目錄', () => {
    const old = book({
      'OEBPS/nav.xhtml': page('<p>x</p>'),
      'OEBPS/toc.ncx': '<?xml version="1.0"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/"><navMap><navPoint><navLabel><text>Old Prologue</text></navLabel><content src="text/one%20a.xhtml"/></navPoint></navMap></ncx>',
    });
    expect(parseEpub(old).chapters[0]!.title).toBe('Old Prologue');
  });
  it('目錄沒列到的章節用內文標題', () => {
    expect(parseEpub(book({ 'OEBPS/nav.xhtml': page('<p>x</p>') })).chapters.map((c) => c.title)).toEqual(['PROLOGUE', 'Ships']);
  });
  it('XHTML 寫壞時改用寬鬆方式讀', () => {
    expect(parseEpub(book({ 'OEBPS/text/two.xhtml': `<html><body><p>Fish & chips<br>are ${'very '.repeat(12)}good</p></body>` })).chapters[1]!.blocks[0]!.text).toMatch(/^Fish & chips are very/);
  });

  const reason = (run: () => unknown) => {
    try {
      run();
    } catch (error) {
      return (error as ImportError).reason;
    }
    return undefined;
  };
  it('有防拷的書直接說明，不當成壞檔', () => {
    const locked = `<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><EncryptedData xmlns="http://www.w3.org/2001/04/xmlenc#"><EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#aes128-cbc"/><CipherData><CipherReference URI="OEBPS/text/two.xhtml"/></CipherData></EncryptedData></encryption>`;
    expect(reason(() => parseEpub(book({ 'META-INF/encryption.xml': locked })))).toBe('locked');
  });
  it('只加密字型的書照常匯入', () => {
    const fonts = `<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><EncryptedData xmlns="http://www.w3.org/2001/04/xmlenc#"><EncryptionMethod Algorithm="http://www.idpf.org/2008/embedding"/><CipherData><CipherReference URI="OEBPS/font.otf"/></CipherData></EncryptedData></encryption>`;
    expect(parseEpub(book({ 'META-INF/encryption.xml': fonts })).chapters).toHaveLength(2);
  });
  it('不是 EPUB 的檔案', () => {
    expect(reason(() => parseEpub(strToU8('hello')))).toBe('invalid');
    expect(reason(() => parseEpub(zipSync({ 'a.txt': strToU8('hi') })))).toBe('invalid');
  });
  it('整本都是圖片時說沒有文字', () => {
    const empty = { 'OEBPS/text/one a.xhtml': page('<img src="a.jpg" alt=""/>'), 'OEBPS/text/two.xhtml': page('<img src="b.jpg" alt=""/>') };
    expect(reason(() => parseEpub(book(empty)))).toBe('empty');
  });
});
