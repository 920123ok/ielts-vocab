import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { merge, ownIssues, stillThere, type Issue } from './issues';

type Reply = { text: string; issues: Issue[] } | { text: string; error: string };

/** 停筆一下就檢查。自己的規則馬上有結果，Harper 第一次要先下載。 */
export function useIssues(text: string, on: boolean): { issues: Issue[]; status: 'off' | 'loading' | 'ready' | 'failed' } {
  const worker = useRef<Worker | null>(null);
  const [harper, setHarper] = useState<Issue[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');

  useEffect(() => {
    if (!on) return;
    setStatus('loading');
    const checker = new Worker(new URL('./checker.worker.ts', import.meta.url), { type: 'module', name: 'checker' });
    checker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if ('error' in data) {
        console.error(data.error);
        setStatus('failed');
      } else {
        setHarper(data.issues);
        setStatus('ready');
      }
    };
    checker.onerror = () => setStatus('failed');
    worker.current = checker;
    return () => {
      checker.terminate();
      worker.current = null;
      setHarper([]);
    };
  }, [on]);

  useEffect(() => {
    if (!on) return;
    const timer = setTimeout(() => worker.current?.postMessage(text), 400);
    return () => clearTimeout(timer);
  }, [text, on]);

  const issues = useMemo(() => (on ? merge(ownIssues(text), harper.filter((issue) => stillThere(text, issue))) : []), [text, harper, on]);
  return { issues, status: on ? status : 'off' };
}
