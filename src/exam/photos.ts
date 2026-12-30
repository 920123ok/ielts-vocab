import { toCanvas } from '../read/ocr';

/** 把幾張照片包成一份 PDF，一張一頁，題本就不用另外寫一套。 */
export function picturesToPdf(pages: readonly { data: Uint8Array; width: number; height: number }[]): Uint8Array {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const places: number[] = [];
  let length = 0;
  const push = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part;
    parts.push(bytes);
    length += bytes.length;
  };
  const object = (id: number, head: string, data?: Uint8Array) => {
    places[id] = length;
    push(`${id} 0 obj\n<<${head}${data ? ` /Length ${data.length}` : ''}>>\n`);
    if (data) { push('stream\n'); push(data); push('\nendstream\n'); }
    push('endobj\n');
  };
  push('%PDF-1.4\n');
  object(1, '/Type /Catalog /Pages 2 0 R');
  object(2, `/Type /Pages /Count ${pages.length} /Kids [${pages.map((_, index) => `${3 + index * 3} 0 R`).join(' ')}]`);
  pages.forEach(({ data, width, height }, index) => {
    const id = 3 + index * 3;
    const wide = 595;
    const tall = Math.round((wide * height) / width);
    object(id, `/Type /Page /Parent 2 0 R /MediaBox [0 0 ${wide} ${tall}] /Resources <</XObject <</P ${id + 1} 0 R>>>> /Contents ${id + 2} 0 R`);
    object(id + 1, `/Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, data);
    object(id + 2, '', encoder.encode(`q ${wide} 0 0 ${tall} 0 0 cm /P Do Q`));
  });
  const start = length;
  push(`xref\n0 ${places.length}\n0000000000 65535 f \n${places.slice(1).map((place) => `${String(place).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${places.length} /Root 1 0 R>>\nstartxref\n${start}\n%%EOF\n`);
  const out = new Uint8Array(length);
  let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return out;
}

export async function photosToPdf(files: readonly File[]): Promise<File> {
  const pages = [];
  for (const file of files) {
    const canvas = await toCanvas(file, 2200);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((made) => (made ? resolve(made) : reject(new Error('照片轉不出來'))), 'image/jpeg', 0.82));
    pages.push({ data: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height });
  }
  return new File([picturesToPdf(pages) as BlobPart], files[0]!.name.replace(/\.[^.]+$/, '.pdf'), { type: 'application/pdf' });
}
