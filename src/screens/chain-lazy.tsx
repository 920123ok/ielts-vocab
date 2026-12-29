import { useEffect, useState } from 'preact/hooks';
import { useTrail } from '../lib/trail';
import type { Card } from '../types';

/** 字根和詞形資料用到時才載入，不拖慢開啟 app。 */
type Loaded = typeof import('./chain');
let loaded: Loaded | null = null;

function useChain(wanted = true): Loaded | null {
  const [chain, setChain] = useState(loaded);
  useEffect(() => {
    if (!wanted || chain) return;
    import('./chain').then((module) => {
      loaded = module;
      setChain(module);
    }, console.error);
  }, [wanted]);
  return chain;
}

export function ChainPreview({ card }: { card: Card }) {
  const chain = useChain();
  return chain && <chain.ChainPreview card={card} />;
}

export function CompleteAll({ cards }: { cards: readonly Card[] }) {
  const chain = useChain();
  return chain && <chain.CompleteAll cards={cards} />;
}

export function ChainButton({ word }: { word: string }) {
  const chain = useChain();
  return chain && <chain.ChainButton word={word} />;
}

export function ChainViewer() {
  const trail = useTrail();
  const chain = useChain(trail.length > 0);
  return chain && trail.length > 0 ? <chain.ChainViewer trail={trail} /> : null;
}
