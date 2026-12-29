import { useEffect, useRef, useState } from 'preact/hooks';
import type { Db } from '../db/db';
import { geminiKey, getPrefs } from '../lib/prefs';
import { annotate, type Annotation } from './annotate';
import type { Chapter } from './epub';
import { GeminiError, type GeminiFailure } from './gemini';
import { getNotes, saveNote } from './shelf';

export type NoteState = 'loading' | GeminiFailure;

/** 一章的註解：先讀存好的，缺的排隊一段一段問 Gemini。換章或關閉時停止。 */
export function useNotes(db: Db, textId: string, title: string, chapterIndex: number, chapter: Chapter | undefined) {
  const [notes, setNotes] = useState<ReadonlyMap<number, Annotation>>(new Map());
  const [states, setStates] = useState<ReadonlyMap<number, NoteState>>(new Map());
  const [ready, setReady] = useState(false);
  const run = useRef({ waiting: [] as number[], known: new Set<number>(), busy: false, abort: new AbortController() });

  useEffect(() => {
    const mine = { waiting: [] as number[], known: new Set<number>(), busy: false, abort: new AbortController() };
    run.current = mine;
    setReady(false);
    setNotes(new Map());
    setStates(new Map());
    void getNotes(db, textId, chapterIndex).then((saved) => {
      if (mine.abort.signal.aborted) return;
      for (const block of saved.keys()) mine.known.add(block);
      setNotes(saved);
      setReady(true);
    });
    return () => mine.abort.abort();
  }, [db, textId, chapterIndex]);

  const setState = (block: number, state: NoteState | undefined) =>
    setStates((old) => {
      const next = new Map(old);
      if (state) next.set(block, state);
      else next.delete(block);
      return next;
    });

  const work = async () => {
    const mine = run.current;
    if (mine.busy || !chapter) return;
    mine.busy = true;
    while (mine.waiting.length > 0) {
      const block = mine.waiting.shift()!;
      try {
        const { signal } = mine.abort;
        const note = await annotate({
          access: { key: geminiKey.get(), model: getPrefs().model },
          title,
          before: chapter.blocks[block - 1]?.text ?? '',
          text: chapter.blocks[block]!.text,
          signal,
        });
        await saveNote(db, textId, chapterIndex, block, note);
        if (signal.aborted) return;
        setNotes((old) => new Map(old).set(block, note));
        setState(block, undefined);
      } catch (error) {
        if (mine.abort.signal.aborted) return;
        const reason = error instanceof GeminiError ? error.reason : 'failed';
        if (!(error instanceof GeminiError)) console.error(error);
        mine.known.delete(block);
        setState(block, reason);
        // 只有這一段有問題時繼續，其他情況再問也會失敗
        if (reason !== 'blocked' && reason !== 'failed') {
          for (const rest of mine.waiting.splice(0)) {
            mine.known.delete(rest);
            setState(rest, undefined);
          }
        }
      }
    }
    mine.busy = false;
  };

  /** first：使用者點了這段，排到最前面，失敗過也重試。 */
  const request = (block: number, first = false) => {
    const { waiting, known } = run.current;
    if (!ready || !geminiKey.get()) return;
    if (known.has(block)) {
      const at = first ? waiting.indexOf(block) : -1;
      if (at > 0) waiting.unshift(...waiting.splice(at, 1));
      return;
    }
    if (!first && states.has(block)) return;
    known.add(block);
    if (first) waiting.unshift(block);
    else waiting.push(block);
    setState(block, 'loading');
    void work();
  };

  /** 換了模型，或覺得註解不對時，再問一次。新的回來前保留舊的。 */
  const redo = (block: number) => {
    if (run.current.waiting.includes(block) || states.get(block) === 'loading') return;
    run.current.known.delete(block);
    request(block, true);
  };

  return { notes, states, ready, request, redo };
}
