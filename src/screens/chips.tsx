/** 一排圓角選項，單選；note 是右邊的小字，例如讀過幾篇。 */
export function Chips({ label, name, value, options, onPick }: { label: string; name: string; value: string; options: readonly { id: string; text: string; say?: string; note?: string }[]; onPick: (id: string) => void }) {
  return (
    <fieldset class="topics" aria-label={label}>
      {options.map(({ id, text, say, note }) => (
        <label key={id}>
          <input type="radio" name={name} class="hidden" checked={value === id} onChange={() => onPick(id)} aria-label={say} />
          {text}
          {note && <small>{note}</small>}
        </label>
      ))}
    </fieldset>
  );
}
