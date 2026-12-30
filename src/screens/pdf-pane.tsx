import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { drawPage, type Pdf } from '../exam/pdf';

const ZOOMS = [1, 1.5, 2, 3];

/** 看得到附近才畫，離開就清掉，幾百頁的題本也不會吃光記憶體。 */
interface PageProps { pdf: Pdf; number: number; width: number; ratio: number; lines: readonly string[]; pen: boolean; onInk: (lines: string[]) => void }
function Page({ pdf, number, width, ratio, lines, pen, onInk }: PageProps) {
  const [drawing, setDrawing] = useState<{ x: number; y: number; path: string; on: number } | null>(null);
  /** 頁寬當 1000，縮放後位置才不會跑掉。 */
  const point = ({ clientX, clientY, currentTarget }: { clientX: number; clientY: number; currentTarget: SVGSVGElement }) => {
    const { left, top } = currentTarget.getBoundingClientRect();
    return { x: Math.round(((clientX - left) / width) * 1000), y: Math.round(((clientY - top) / width) * 1000) };
  };
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setNear(entry!.isIntersecting), { root: canvas.current!.closest('.pages'), rootMargin: '100% 0px' });
    observer.observe(canvas.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const element = canvas.current!;
    if (!near || width === 0) return;
    const cancel = drawPage(pdf, number, element, width);
    return () => {
      cancel();
      element.width = element.height = 0;
    };
  }, [near, pdf, number, width]);
  return (
    <div class="sheet-page" style={{ width: `${width}px`, height: `${width * ratio}px` }}>
      <canvas ref={canvas} data-page={number} role="img" aria-label={`第 ${number} 頁`} />
      <svg
        viewBox={`0 0 1000 ${1000 * ratio}`}
        aria-hidden="true"
        data-pen={pen}
        onPointerDown={(event) => {
          if (!pen || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          const { x, y } = point(event);
          setDrawing({ x, y, path: `M${x} ${y}`, on: [...event.currentTarget.children].indexOf(event.target as Element) });
        }}
        onPointerMove={(event) => {
          if (!drawing) return;
          const { x, y } = point(event);
          // 手抖一點也畫成直的，像沿著字劃過去
          setDrawing({ ...drawing, path: Math.abs(y - drawing.y) < 14 ? `M${drawing.x} ${drawing.y}H${x}` : `${drawing.path}L${x} ${y}` });
        }}
        onPointerCancel={() => setDrawing(null)}
        onPointerUp={() => {
          if (!drawing) return;
          setDrawing(null);
          // 沒有移動就是點一下：點在線上就擦掉那條
          if (/[HL]/.test(drawing.path)) onInk([...lines, drawing.path]);
          else if (drawing.on >= 0) onInk(lines.filter((_, at) => at !== drawing.on));
        }}
      >
        {lines.map((path, index) => (
          <path key={index} d={path} />
        ))}
        {drawing && <path d={drawing.path} />}
      </svg>
    </div>
  );
}

interface PaneProps {
  pdf: Pdf;
  ratio: number;
  name: string;
  start: number;
  ink: Readonly<Record<number, string[]>>;
  pen: boolean;
  onPage: (page: number) => void;
  onInk: (page: number, lines: string[]) => void;
  children?: ComponentChildren;
}

/** 一份 PDF 的捲動視窗。並排時有兩個，各看各的頁。 */
export function Pane({ pdf, ratio, name, start, ink, pen, onPage, onInk, children }: PaneProps) {
  const pages = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(0);
  const [page, setPage] = useState(start);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => setWidth(pages.current!.clientWidth));
    observer.observe(pages.current!);
    return () => observer.disconnect();
  }, []);
  const wide = width * ZOOMS[zoom]!;
  const goTo = (number: number) => pages.current?.querySelector(`[data-page='${number}']`)?.scrollIntoView();
  // 開啟和縮放後回到同一頁
  useLayoutEffect(() => {
    if (wide > 0) goTo(page);
  }, [wide]);
  useEffect(() => onPage(page), [page]);
  return (
    <section class="pane" aria-label={name}>
      <div
        ref={pages}
        class="pages"
        tabindex={0}
        onScroll={(event) => {
          const { top, left, height } = event.currentTarget.getBoundingClientRect();
          const at = document.elementsFromPoint(left + 8, top + height / 3).find((element) => element instanceof HTMLCanvasElement && event.currentTarget.contains(element));
          if (at) setPage(Number((at as HTMLElement).dataset['page']));
        }}
      >
        {wide > 0 && Array.from({ length: pdf.numPages }, (_, index) => (
          <Page key={index} pdf={pdf} number={index + 1} width={wide} ratio={ratio} lines={ink[index + 1] ?? []} pen={pen} onInk={(lines) => onInk(index + 1, lines)} />
        ))}
      </div>
      <div class="pill">
        <button type="button" aria-label="縮小" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}>−</button>
        <button type="button" aria-label="放大" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)}>+</button>
        <label>
          <input type="number" inputmode="numeric" aria-label="頁碼" min={1} max={pdf.numPages} value={page} onChange={(event) => goTo(Math.min(pdf.numPages, Math.max(1, event.currentTarget.valueAsNumber || 1)))} />
          / {pdf.numPages}
        </label>
        {children}
      </div>
    </section>
  );
}
