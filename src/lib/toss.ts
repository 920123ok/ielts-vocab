import { useLayoutEffect, useRef } from 'preact/hooks';
import { getPrefs } from './prefs';
import { still } from './feel';

function copyOf(card: HTMLElement): HTMLElement {
  const copy = card.cloneNode(true) as HTMLElement;
  copy.classList.add('copy');
  copy.inert = true;
  copy.setAttribute('aria-hidden', 'true');
  return copy;
}

/** 換張：先複製眼前這張，換張時呼叫回傳的函式把它甩出去，底下已經是下一張。 */
export function toss(card: HTMLElement | null | undefined, to: 'next' | 'previous'): () => void {
  if (!card || still()) return () => {};
  const dialog = card.closest('dialog');
  const { left, top, width, height } = card.getBoundingClientRect();
  const copy = copyOf(card);
  copy.classList.add('tossed');
  Object.assign(copy.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`, transform: '', transition: 'none' });
  const side = to === 'next' ? -1 : 1;
  // 拖到一半放開時，從手指的位置接著甩
  const start = card.style.transform || 'none';
  return () => {
    dialog?.append(copy);
    const flight = copy.animate([{ transform: start }, { transform: `translate(${side * (innerWidth + width) / 2}px, 3rem) rotate(${side * 18}deg)`, opacity: 0.9 }], { duration: 340, easing: 'cubic-bezier(0.4, 0, 0.7, 0.4)' });
    flight.onfinish = flight.oncancel = () => copy.remove();
  };
}

const TURN: KeyframeAnimationOptions = { duration: 480, easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)' };
const angle = (degrees: number) => `perspective(75rem) rotateY(${degrees}deg)`;

/**
 * 翻面：整張卡轉過去，背面是答案。翻之前呼叫回傳的函式留下正面，
 * open 變了、背面畫好之後，兩面背對背一起轉。
 */
export function useTurn(open: boolean) {
  const slider = useRef<HTMLDivElement>(null);
  const front = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const back = slider.current;
    const copy = front.current;
    front.current = null;
    if (!back || !copy) return;
    const stage = back.parentElement!;
    Object.assign(copy.style, { position: 'absolute', top: `${back.offsetTop}px`, left: `${back.offsetLeft}px`, width: `${back.offsetWidth}px`, height: `${back.offsetHeight}px`, minHeight: '0', margin: '0' });
    const side = open ? 1 : -1;
    stage.append(copy);
    for (const face of [copy, back]) face.classList.add('turning');
    copy.animate([{ transform: angle(0) }, { transform: angle(180 * side) }], TURN);
    const turn = back.animate([{ transform: angle(-180 * side) }, { transform: angle(0) }], TURN);
    const end = () => {
      copy.remove();
      back.classList.remove('turning');
    };
    turn.onfinish = turn.oncancel = end;
    return () => {
      turn.cancel();
      end();
    };
  }, [open]);
  const keep = () => {
    if (slider.current && getPrefs().look.turn === 'flip' && !still()) front.current = copyOf(slider.current);
  };
  return { slider, keep };
}
