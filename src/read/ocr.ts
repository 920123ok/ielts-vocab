import { createWorker, PSM, type Page, type Worker } from 'tesseract.js';
import { ImportError } from './epub';

const home = () => new URL(`${import.meta.env.BASE_URL}ocr/`, location.href).href;
/** 照片太大只會變慢，辨識不會更準。 */
const LONGEST = 2600;
/** 低於這個信心的多半是插圖或陰影。 */
const SURE = 45;

let ready: Promise<Worker> | undefined;
/** 程式和英文字形共約 7 MB，第一次用才下載。 */
const worker = () => (ready ??= createWorker('eng', 1, { workerPath: `${home()}worker.min.js`, corePath: home(), langPath: home(), workerBlobURL: false })
  .then(async (made) => { await made.setParameters({ tessedit_pageseg_mode: PSM.AUTO }); return made; })
  .catch((error: unknown) => { ready = undefined; console.error(error); throw new ImportError('offline'); }));

export async function toCanvas(file: Blob, longest = LONGEST): Promise<HTMLCanvasElement> {
  const image = await createImageBitmap(file).catch(() => { throw new ImportError('photo'); });
  const scale = Math.min(1, longest / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas;
}

/** 把同一段的幾行接起來，行尾斷開的字接回去。 */
export const joinLines = (lines: readonly string[]) => lines.map((line) => line.trim()).filter(Boolean).join('\n').replace(/(\p{Ll})[-‐]\n(\p{Ll})/gu, '$1$2').replace(/\s+/g, ' ').trim();

export async function readPicture(canvas: HTMLCanvasElement): Promise<string[]> {
  const { data } = await (await worker()).recognize(canvas, { rotateAuto: true }, { text: false, blocks: true }) as { data: Page };
  return (data.blocks ?? []).flatMap(({ paragraphs }) => paragraphs).filter(({ confidence }) => confidence >= SURE).map(({ lines }) => joinLines(lines.map(({ text }) => text))).filter((text) => /\w/.test(text));
}
