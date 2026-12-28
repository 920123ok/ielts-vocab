import { useEffect, useState } from 'preact/hooks';
import { SEED_CARDS } from '../data/seed';
import type { Card } from '../types';
import { allCards, openDb, seedOnce } from './db';

async function load(): Promise<Card[]> {
  const db = await openDb();
  await seedOnce(db, SEED_CARDS);
  return allCards(db);
}

let loading: Promise<Card[]> | undefined;

export type CardsState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; cards: Card[] };

export function useCards(): CardsState {
  const [state, setState] = useState<CardsState>({ status: 'loading' });
  useEffect(() => {
    let alive = true;
    loading ??= load();
    loading.then(
      (cards) => alive && setState({ status: 'ready', cards }),
      (error) => {
        console.error(error);
        loading = undefined; // 下次進入畫面時重試
        if (alive) setState({ status: 'error' });
      },
    );
    return () => {
      alive = false;
    };
  }, []);
  return state;
}
