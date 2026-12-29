import { useState } from 'preact/hooks';
import { COLOURS, notesText, SHAPES, type Colour, type Line, type Shape } from '../read/lines';

export function Colours({ value, onPick }: { value?: Colour | undefined; onPick: (colour: Colour) => void }) {
  return (
    <span class="colours">
      {COLOURS.map(([colour, name]) => (
        <button key={colour} type="button" aria-label={`畫${name}`} aria-pressed={value === colour} data-line={colour} onClick={() => onPick(colour)} />
      ))}
    </span>
  );
}

export function Shapes({ value, onPick }: { value: Shape; onPick: (shape: Shape) => void }) {
  return (
    <span class="shapes">
      {SHAPES.map(([shape, name]) => (
        <button key={shape} type="button" aria-label={name} aria-pressed={value === shape} onClick={() => onPick(shape)}><span data-line="1" data-shape={shape}>字</span></button>
      ))}
    </span>
  );
}

/** 拿著筆時的樣子。unit：點一下畫一句，或畫整段。 */
export interface Pen {
  colour: Colour;
  shape: Shape;
  unit: 'sentence' | 'block';
}

/** 畫筆：挑好樣子後連續畫，不必每次再選。 */
export function PenBar({ pen, onChange, onClose }: { pen: Pen; onChange: (pen: Pen) => void; onClose: () => void }) {
  return (
    <section class="sheet pen" aria-label="畫筆" onPointerDown={(event) => event.preventDefault()} onMouseDown={(event) => event.preventDefault()}>
      <Colours value={pen.colour} onPick={(colour) => onChange({ ...pen, colour })} />
      <Shapes value={pen.shape} onPick={(shape) => onChange({ ...pen, shape })} />
      <span class="shapes units">
        <button type="button" aria-pressed={pen.unit === 'sentence'} onClick={() => onChange({ ...pen, unit: 'sentence' })}>一句</button>
        <button type="button" aria-pressed={pen.unit === 'block'} onClick={() => onChange({ ...pen, unit: 'block' })}>整段</button>
      </span>
      <button type="button" class="add" onClick={onClose}>畫好了</button>
      <p class="gloss">點一下就畫{pen.unit === 'sentence' ? '那一句' : '那一段'}，拖曳可以自己選範圍。點畫過的地方寫註記。</p>
    </section>
  );
}

/** 一條線的顏色、樣子和筆記。 */
export function LineEditor({ line, onChange, onErase }: { line: Line; onChange: (next: Partial<Pick<Line, 'colour' | 'shape' | 'note'>>) => void; onErase: () => void }) {
  return (
    <div class="line-editor">
      <div class="line-row">
        <Colours value={line.colour} onPick={(colour) => onChange({ colour })} />
        <Shapes value={line.shape ?? 'mark'} onPick={(shape) => onChange({ shape })} />
        <button type="button" class="quiet" onClick={onErase}>擦掉</button>
      </div>
      <textarea class="own" rows={2} aria-label="筆記" placeholder="寫筆記，會自動存檔" value={line.note} onInput={(event) => onChange({ note: event.currentTarget.value })} />
    </div>
  );
}

export function LineList({ title, lines, onJump, onClose }: { title: string; lines: readonly Line[]; onJump: (line: Line) => void; onClose?: (() => void) | undefined }) {
  const [copied, setCopied] = useState('');
  const copy = () => navigator.clipboard.writeText(notesText(title, lines)).then(() => setCopied('已複製'), () => setCopied('沒有複製成功，請再按一次'));
  return (
    <section class="sheet" aria-label="畫線和筆記">
      {onClose && <button type="button" class="sheet-close quiet" onClick={onClose}>收起</button>}
      {lines.length === 0 ? (
        <p>還沒有畫線。長按或拖曳選一段文字，再挑顏色；也可以按上面的「畫筆」，連續畫好幾句。</p>
      ) : (
        <>
          <ul class="line-list">
            {lines.map((line) => (
              <li key={line.id}>
                <button type="button" data-line={line.colour} onClick={() => onJump(line)}>
                  <span lang="en">{line.quote}</span>
                  {line.note && <span class="gloss">{line.note}</span>}
                </button>
              </li>
            ))}
          </ul>
          <button type="button" class="add" onClick={copy}>複製全部</button>
          {copied && <p class="gloss" role="status">{copied}</p>}
        </>
      )}
    </section>
  );
}
