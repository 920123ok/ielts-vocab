import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

/** PDF 上的一小段字：位置以左下角為原點，單位是 pt。 */
export interface Run {
  text: string;
  page: number;
  x: number;
  y: number;
  width: number;
  size: number;
  /** 字型家族，去掉子集代碼和粗細。 */
  family: string;
  bold: boolean;
}

/** 讀出 PDF 裡橫排的字；直排或斜排的（多半是圖說）不要。 */
export async function pdfRuns(data: Uint8Array): Promise<Run[]> {
  const doc = await getDocument({ data, verbosity: 0, useSystemFonts: true, fontExtraProperties: true }).promise;
  const runs: Run[] = [];
  for (let number = 1; number <= doc.numPages; number++) {
    const page = await doc.getPage(number);
    await page.getOperatorList(); // 載入字型，才查得到字型名稱
    for (const item of (await page.getTextContent()).items) {
      if (!('str' in item) || !item.str.trim() || item.transform[1] !== 0) continue;
      const font = page.commonObjs.has(item.fontName) ? String(page.commonObjs.get(item.fontName)?.name ?? '') : '';
      const name = font.replace(/^[A-Z]{6}\+/, '');
      runs.push({
        text: item.str,
        page: number,
        x: item.transform[4],
        y: item.transform[5],
        width: item.width,
        size: Math.hypot(item.transform[2], item.transform[3]),
        family: name.replace(/[-,].*$/, ''),
        bold: /bold|black|heavy|semi/i.test(name),
      });
    }
  }
  await doc.loadingTask.destroy();
  return runs;
}
