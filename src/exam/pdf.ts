import { getDocument, GlobalWorkerOptions, PasswordException, type PDFDocumentProxy } from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { Word } from './answers';

GlobalWorkerOptions.workerSrc = worker;
const folder = `${import.meta.env.BASE_URL}pdf/`;

export type Pdf = PDFDocumentProxy;

export async function openPdf(file: Blob): Promise<Pdf> {
  return getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    cMapUrl: `${folder}cmaps/`,
    standardFontDataUrl: `${folder}standard_fonts/`,
    wasmUrl: `${folder}wasm/`,
  }).promise;
}

export const isLocked = (error: unknown) => error instanceof PasswordException;

/** 畫一頁。回傳取消的函式。 */
export function drawPage(pdf: Pdf, number: number, canvas: HTMLCanvasElement, width: number): () => void {
  let cancel = () => {};
  let cancelled = false;
  void (async () => {
    const page = await pdf.getPage(number);
    if (cancelled) return;
    const viewport = page.getViewport({ scale: 1 });
    // 手機的畫布太大會畫不出來，寬度最多 2400 點
    const scaled = page.getViewport({ scale: Math.min(width * devicePixelRatio, 2400) / viewport.width });
    canvas.width = Math.round(scaled.width);
    canvas.height = Math.round(scaled.height);
    const task = page.render({ canvas, viewport: scaled });
    cancel = () => task.cancel();
    await task.promise;
  })().catch((error: unknown) => {
    if (!cancelled) console.error('PDF 這一頁畫不出來', number, error);
  });
  return () => {
    cancelled = true;
    cancel();
  };
}

/** 畫成一張圖，給掃描檔認字用。 */
export async function renderPage(pdf: Pdf, number: number): Promise<HTMLCanvasElement> {
  const page = await pdf.getPage(number);
  const plain = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: 2200 / Math.max(plain.width, plain.height) });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  await page.render({ canvas, viewport }).promise;
  return canvas;
}

/** 一頁的字和位置；掃描檔是空的。 */
export async function readWords(pdf: Pdf, number: number): Promise<Word[]> {
  const { items } = await (await pdf.getPage(number)).getTextContent();
  return items.flatMap((item) => ('str' in item && item.str.trim() ? [{ x: item.transform[4] as number, y: item.transform[5] as number, width: item.width, height: item.height || 10, text: item.str }] : []));
}
