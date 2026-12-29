import { createStore } from './store';

const trail = createStore<readonly string[]>([]);

/** 打開一個字的字串；已經打開時往下走一步，可以返回。 */
export const openChain = (word: string) => trail.set([...trail.get(), word]);
export const chainBack = () => trail.set(trail.get().slice(0, -1));
export const closeChain = () => trail.set([]);
export const useTrail = trail.use;
export const chainIsOpen = () => trail.get().length > 0;
