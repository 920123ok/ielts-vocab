import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useLibrary } from '../db/library';
import { cardKey, isGo, useKeys } from '../lib/keys';
import { resolveSwipe } from '../lib/swipe';
import { feel } from '../lib/feel';
import { toss, useTurn } from '../lib/toss';
import { closeViewer, useViewing, viewCard, type Viewing } from '../lib/viewer';
import { stopSpeaking } from '../speech/speak';
import { Face } from './face';

function Viewer({ cards, index, open: start = false }: Viewing) {
  const library = useLibrary();
  const dialog = useRef<HTMLDialogElement>(null);
  const drag = useRef<{ x: number; at: number; moved: boolean } | null>(null);
  const [open, setOpen] = useState(start);
  const { slider, keep } = useTurn(open);
  const [direction, setDirection] = useState<'next' | 'previous' | null>(null);
  const listed = cards[index]!;
  // 看的時候補了例句或字根，馬上換成新的
  const card = (library.status === 'ready' && library.cards.find(({ id }) => id === listed.id)) || listed;

  useLayoutEffect(() => {
    dialog.current?.showModal();
    dialog.current?.focus();
    return stopSpeaking;
  }, []);

  const go = (to: 'next' | 'previous') => {
    const target = index + (to === 'next' ? 1 : -1);
    if (!cards[target]) return;
    toss(slider.current, to)();
    stopSpeaking();
    setOpen(false);
    setDirection(to);
    viewCard(cards, target);
  };
  const toggle = () => {
    feel('flip');
    keep();
    setOpen((value) => !value);
  };

  const moveTo = (dx: number, animate: boolean) => {
    const element = slider.current;
    if (!element) return;
    element.style.transition = animate ? '' : 'none';
    element.style.transform = dx ? `translateX(${dx}px) rotate(${dx / 40}deg)` : '';
  };

  useKeys((event) => {
    if (event.key === 'ArrowRight') go('next');
    else if (event.key === 'ArrowLeft') go('previous');
    else if (isGo(event)) {
      event.preventDefault();
      if (open && cards[index + 1]) go('next');
      else toggle();
    } else cardKey(event, card, open);
  });

  return (
    <dialog ref={dialog} tabindex={-1} class="viewer" aria-label="單字卡" onClose={closeViewer}>
      <header>
        <span>{index + 1} / {cards.length}</span>
        <button type="button" class="quiet" onClick={() => dialog.current?.close()}>關閉</button>
      </header>
      <div
        class="stage"
        onPointerDown={(event) => {
          if (event.isPrimary && !(event.target as Element).closest('textarea')) drag.current = { x: event.clientX, at: event.timeStamp, moved: false };
        }}
        onPointerMove={(event) => {
          const start = drag.current;
          if (!start) return;
          const dx = event.clientX - start.x;
          if (!start.moved && Math.abs(dx) < 8) return;
          if (!start.moved) {
            start.moved = true;
            event.currentTarget.setPointerCapture(event.pointerId);
          }
          moveTo(dx, false);
        }}
        onPointerUp={(event) => {
          const start = drag.current;
          drag.current = null;
          if (!start) return;
          if (start.moved) {
            const result = resolveSwipe(event.clientX - start.x, event.timeStamp - start.at, event.currentTarget.clientWidth);
            if (result !== 'stay') go(result);
          }
          moveTo(0, true);
          if (start.moved) return;
          if (!(event.target as Element).closest('button, details')) {
            toggle();
          }
        }}
        onPointerCancel={() => {
          drag.current = null;
          moveTo(0, true);
        }}
      >
        <div ref={slider} class="slider">
          <Face key={card.id} card={card} open={open} from={direction} />
        </div>
      </div>
      {/* 滑鼠點過的按鈕不留焦點，接著按 Enter 才會換張 */}
      <footer onClick={(event) => event.detail > 0 && dialog.current?.focus()}>
        <button type="button" disabled={index === 0} onClick={() => go('previous')}>上一張</button>
        <button type="button" class="main" data-feel="own" onClick={toggle}>{open ? '收起' : <>看解釋<kbd aria-hidden="true">Enter</kbd></>}</button>
        <button type="button" disabled={index === cards.length - 1} onClick={() => go('next')}>下一張{open && <kbd aria-hidden="true">Enter</kbd>}</button>
      </footer>
    </dialog>
  );
}

export function CardViewer() {
  const viewing = useViewing();
  return viewing && <Viewer key={viewing.open ? viewing.cards[0]!.id : ''} {...viewing} />;
}
