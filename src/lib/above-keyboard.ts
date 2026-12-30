import type { RefObject } from 'preact';
import { useLayoutEffect } from 'preact/hooks';

/** 手機鍵盤升起時，把整個視窗縮到鍵盤上面，底下的按鈕才不會被蓋住。 */
export function useAboveKeyboard(dialog: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const fit = () => {
      const covered = view.scale === 1 && window.innerHeight - view.height > 80;
      dialog.current?.style.setProperty('height', covered ? `${view.height}px` : '');
      dialog.current?.style.setProperty('top', covered ? `${view.offsetTop}px` : '');
      dialog.current?.toggleAttribute('data-typing', covered);
    };
    fit();
    view.addEventListener('resize', fit);
    view.addEventListener('scroll', fit);
    return () => {
      view.removeEventListener('resize', fit);
      view.removeEventListener('scroll', fit);
    };
  }, []);
}
