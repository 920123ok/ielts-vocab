import { useState } from 'preact/hooks';
import { COLOURS, notesText, type Colour, type Line } from '../read/lines';

export function Colours({ value, onPick }: { value?: Colour | undefined; onPick: (colour: Colour) => void }) {
  return (
    <span class="colours">
      {COLOURS.map(([colour, name]) => (
        <button key={colour} type="button" aria-label={`畫${name}`} aria-pressed={value === colour} data-line={colour} onClick={() => onPick(colour)} />
      ))}
    </span>
  );
}

/** 一條線的顏色和筆記。 */
export function LineEditor({ line, onChange, onErase }: { line: Line; onChange: (next: Partial<Pick<Line, 'colour' | 'note'>>) => void; onErase: () => void }) {
  return (
    <div class="line-editor">
      <div class="line-row">
        <Colours value={line.colour} onPick={(colour) => onChange({ colour })} />
        <button type="button" class="quiet" onClick={onErase}>擦掉</button>
      </div>
      <textarea class="own" rows={2} aria-label="筆記" placeholder="寫筆記，會自動存檔" value={line.note} onInput={(event) => onChange({ note: event.currentTarget.value })} />
    </div>
  );
}

export function LineList({ title, lines, onJump, onClose }: { title: string; lines: readonly Line[]; onJump: (line: Line) => void; onClose: () => void }) {
  const [copied, setCopied] = useState('');
  const copy = () => navigator.clipboard.writeText(notesText(title, lines)).then(() => setCopied('已複製'), () => setCopied('沒有複製成功，請再按一次'));
  return (
    <section class="sheet" aria-label="畫線和筆記">
      <button type="button" class="sheet-close quiet" onClick={onClose}>收起</button>
      {lines.length === 0 ? (
        <p>還沒有畫線。長按或拖曳選一段文字，再挑顏色；也可以點一個字，把整句畫起來。</p>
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
