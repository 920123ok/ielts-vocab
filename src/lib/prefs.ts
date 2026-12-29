import { useEffect, useState } from 'preact/hooks';
import { openDb } from '../db/db';

export interface Prefs {
  /** bf_emma、bm_george，或 system:<voiceURI>。 */
  voice: string;
  slow: boolean;
}

let prefs: Prefs = { voice: 'bf_emma', slow: false };
const listeners = new Set<() => void>();

export const getPrefs = () => prefs;

function apply(next: Partial<Prefs>) {
  prefs = { ...prefs, ...next };
  listeners.forEach((fn) => fn());
}

export async function loadPrefs(): Promise<void> {
  const db = await openDb();
  apply(((await db.get('meta', 'prefs')) ?? {}) as Partial<Prefs>);
  db.close();
}

export async function setPrefs(next: Partial<Prefs>): Promise<void> {
  apply(next);
  const db = await openDb();
  await db.put('meta', prefs, 'prefs');
  db.close();
}

export function usePrefs(): Prefs {
  const [value, setValue] = useState(prefs);
  useEffect(() => {
    const update = () => setValue(prefs);
    listeners.add(update);
    update();
    return () => void listeners.delete(update);
  }, []);
  return value;
}
