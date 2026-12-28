import { useEffect, useRef, useState } from 'preact/hooks';
import { resolveSwipe } from '../lib/swipe';
import { topicArt } from '../lib/topic-art';
import { closeViewer, useViewing, viewCard, type Viewing } from '../lib/viewer';
import { stopSpeaking } from '../speech/speak';
import type { Card } from '../types';
import { SpeakButton } from './speak-button';

function Face({ card, open, from }: { card: Card; open: boolean; from: 'next' | 'previous' | null }) {
  const art = topicArt(card.topics);
  return (
    <div class="face" data-open={open} data-from={from}>
      {art && (
        <picture>
          <source srcset={art.still} media="(prefers-reduced-motion: reduce)" />
          <img class="art" src={art.moving} alt="" width="72" height="72" draggable={false} />
        </picture>
      )}
      <p class="headword" lang="en"><span>{card.word}</span></p>
      <p class="meta" lang="en">{card.ipa} {card.pos}</p>
      <SpeakButton text={card.word} label={`播放 ${card.word}`} />
      <p class="meta">Band {card.band}　{card.topics.join('、')}</p>
      <div class="answer" inert={!open}>
        <div>
          <p class="zh">{card.zh}</p>
          <p lang="en">{card.en}</p>
          <div class="example">
            <p lang="en">{card.example}</p>
            <p class="gloss">{card.exampleZh}</p>
            <SpeakButton text={card.example} label="播放例句" />
          </div>
          <dl>
            <dt>搭配詞</dt>
            <dd lang="en">{card.collocations.join(', ')}</dd>
            <dt>同義詞</dt>
            <dd lang="en">{card.synonyms.join(', ')}</dd>
          </dl>
        </div>
      </div>
    </div>
  );
}

function Viewer({ cards, index }: Viewing) {
  const dialog = useRef<HTMLDialogElement>(null);
  const slider = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; at: number; moved: boolean } | null>(null);
  const [open, setOpen] = useState(false);
  const [direction, setDirection] = useState<'next' | 'previous' | null>(null);
  const card = cards[index]!;

  useEffect(() => {
    dialog.current?.showModal();
    return stopSpeaking;
  }, []);

  const go = (to: 'next' | 'previous') => {
    const target = index + (to === 'next' ? 1 : -1);
    if (!cards[target]) return;
    stopSpeaking();
    setOpen(false);
    setDirection(to);
    viewCard(cards, target);
  };
  const toggle = () => setOpen((value) => !value);

  const moveTo = (dx: number, animate: boolean) => {
    const element = slider.current;
    if (!element) return;
    element.style.transition = animate ? '' : 'none';
    element.style.transform = dx ? `translateX(${dx}px) rotate(${dx / 40}deg)` : '';
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowRight') go('next');
    else if (event.key === 'ArrowLeft') go('previous');
    else if (event.key === ' ' && !(event.target instanceof HTMLButtonElement)) {
      event.preventDefault();
      toggle();
    }
  };

  return (
    <dialog ref={dialog} class="viewer" aria-label="單字卡" onClose={closeViewer} onKeyDown={onKeyDown}>
      <header>
        <span>{index + 1} / {cards.length}</span>
        <button type="button" class="quiet" onClick={() => dialog.current?.close()}>關閉</button>
      </header>
      <div
        class="stage"
        onPointerDown={(event) => {
          if (event.isPrimary) drag.current = { x: event.clientX, at: event.timeStamp, moved: false };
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
          moveTo(0, true);
          if (start.moved) {
            const result = resolveSwipe(event.clientX - start.x, event.timeStamp - start.at, event.currentTarget.clientWidth);
            if (result !== 'stay') go(result);
          } else if (!(event.target as Element).closest('button')) {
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
      <footer>
        <button type="button" disabled={index === 0} onClick={() => go('previous')}>上一張</button>
        <button type="button" class="main" onClick={toggle}>{open ? '收起' : '看解釋'}</button>
        <button type="button" disabled={index === cards.length - 1} onClick={() => go('next')}>下一張</button>
      </footer>
    </dialog>
  );
}

export function CardViewer() {
  const viewing = useViewing();
  return viewing && <Viewer {...viewing} />;
}
