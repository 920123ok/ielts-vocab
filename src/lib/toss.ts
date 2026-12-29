import { getPrefs } from './prefs';

/** 疊卡排版：先複製眼前這張，換張時呼叫回傳的函式把它甩出去，底下已經是下一張。 */
export function toss(card: HTMLElement | null | undefined, to: 'next' | 'previous'): () => void {
  if (!card || getPrefs().look.layout !== 'deck' || matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const dialog = card.closest('dialog');
  const { left, top, width, height } = card.getBoundingClientRect();
  const copy = card.cloneNode(true) as HTMLElement;
  copy.classList.add('tossed');
  copy.inert = true;
  Object.assign(copy.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`, transform: '', transition: 'none' });
  const side = to === 'next' ? -1 : 1;
  // 拖到一半放開時，從手指的位置接著甩
  const start = card.style.transform || 'none';
  return () => {
    dialog?.append(copy);
    const flight = copy.animate([{ transform: start }, { transform: `translate(${side * (innerWidth + width) / 2}px, 3rem) rotate(${side * 18}deg)`, opacity: 0.9 }], { duration: 380, easing: 'cubic-bezier(0.4, 0, 0.7, 0.4)' });
    flight.onfinish = flight.oncancel = () => copy.remove();
  };
}
