import { KINDS, narrow, SUBJECT, SUB_PIC, tilesOf, type Facet, type Item, type Kind, type Path } from '../listen/index-path';
import type { Topic } from '../types';
import { Picture } from './picture';

const LABEL = { kind: '題型', topic: '主題', sub: '內容' } as const;

/** 圖示索引：點一格進一層，到剩十來項才列出來。 */
export function ListenIndex({ items, path, onEnter }: { items: readonly Item[]; path: Path; onEnter: (path: Path) => void }) {
  const { shown, next } = narrow(items, path);
  const home = !Object.keys(path).length;
  const facets: Facet[] = home ? ['kind', 'topic'] : next ? [next] : [];
  return (
    <>
      {!home && (
        <div class="shelf-path">
          <button type="button" class="quiet" onClick={() => history.back()}>返回</button>
          <h2>{[path.kind && KINDS[path.kind].name, path.topic, path.sub].filter(Boolean).join('　')}</h2>
        </div>
      )}
      {items.length > 0 && facets.map((facet) => (
        <section key={facet} class="shelves" aria-label={LABEL[facet]}>
          {home && <h2>{LABEL[facet]}</h2>}
          <div>
            {tilesOf(shown, facet).map(({ id, count, done }) => {
              const kind = facet === 'kind' ? KINDS[id as Kind] : null;
              return (
                <button key={id} type="button" class="shelf" onClick={() => onEnter({ ...path, [facet]: id })}>
                  <Picture name={kind?.pic ?? (facet === 'sub' ? SUB_PIC[id]! : SUBJECT[id as Topic])} size={40} />
                  <span>{kind?.name ?? id}{kind?.part && <small lang="en">{kind.part}</small>}</span>
                  <small>{done > 0 && `${done} / `}{count}</small>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}
