import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useLibrary } from '../db/library';
import { searchCards } from '../lib/search';
import { viewCard } from '../lib/viewer';
import { Highlight } from './highlight';

const LIMIT = 8;

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;

export function QuickSearch() {
  const dialog = useRef<HTMLDialogElement>(null);
  const state = useLibrary();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const hits = useMemo(
    () => (state.status === 'ready' && query.trim() ? searchCards(state.cards, query).slice(0, LIMIT) : []),
    [state, query],
  );

  const open = () => {
    setQuery('');
    setActive(0);
    dialog.current?.showModal();
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || document.querySelector('dialog[open]')) return;
      const shortcut = event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey);
      if (shortcut || (event.key === '/' && !isTyping(event.target))) {
        event.preventDefault();
        open();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const choose = (index: number) => {
    if (!hits[index]) return;
    dialog.current?.close();
    viewCard(hits, index);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.isComposing) return; // 注音選字時的 Enter 和方向鍵不處理
    if (event.key === 'Enter') {
      event.preventDefault();
      choose(active);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((value) => Math.max(0, Math.min(hits.length - 1, value + step)));
    }
  };

  return (
    <>
      <button type="button" class="search-open" aria-label="快速搜尋" title="快速搜尋（/ 或 ⌘K）" onClick={open}>
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 10.5a6 6 0 1 0 12 0 6 6 0 1 0-12 0M15 15l5 5" /></svg>
      </button>
      <dialog
        ref={dialog}
        class="quick"
        aria-label="快速搜尋"
        onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
      >
        <div class="quick-body">
          <input
            type="text"
            enterkeyhint="search"
            list={undefined}
            aria-label="快速搜尋"
            role="combobox"
            aria-expanded={hits.length > 0}
            aria-controls="quick-hits"
            aria-activedescendant={hits[active] ? `quick-${active}` : undefined}
            placeholder="輸入英文、中文或同義詞"
            autocapitalize="off"
            autocomplete="off"
            value={query}
            onInput={(event) => {
              setQuery(event.currentTarget.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
          />
          <ul id="quick-hits" role="listbox" aria-label="搜尋結果">
            {hits.map((card, index) => (
              <li
                key={card.id}
                id={`quick-${index}`}
                role="option"
                aria-selected={index === active}
                onClick={() => choose(index)}
              >
                <span class="word" lang="en"><Highlight text={card.word} query={query} /></span>
                <span class="gloss"><Highlight text={card.zh} query={query} /></span>
              </li>
            ))}
          </ul>
          {query.trim() && hits.length === 0 && <p class="lead">找不到符合的卡片，換個字試試。</p>}
        </div>
      </dialog>
    </>
  );
}
