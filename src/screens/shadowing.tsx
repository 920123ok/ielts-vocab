import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { record, type Take } from '../listen/recorder';
import { Icon } from './dock-icon';

/** 一條錄音畫幾根。 */
const BARS = 48;
function squeeze(levels: readonly number[]): number[] {
  if (levels.length <= BARS) return [...levels];
  return Array.from({ length: BARS }, (_, at) => Math.max(...levels.slice(Math.floor((at * levels.length) / BARS), Math.floor(((at + 1) * levels.length) / BARS))));
}

/** 跟讀一句：錄下來，和原音輪流聽。 */
export function Shadowing({ seconds, children, onOriginal, onQuiet }: { seconds: number | null; children: ComponentChildren; onOriginal: () => void; onQuiet: () => void }) {
  const session = useRef<Awaited<ReturnType<typeof record>> | null>(null);
  const player = useRef<HTMLAudioElement>(null);
  const gone = useRef(false);
  const [recording, setRecording] = useState(false);
  const [levels, setLevels] = useState<number[]>([]);
  const [take, setTake] = useState<Take | null>(null);
  const [problem, setProblem] = useState('');
  useEffect(() => () => {
    gone.current = true;
    session.current?.cancel();
  }, []);
  useEffect(() => () => void (take && URL.revokeObjectURL(take.url)), [take]);

  const toggle = async () => {
    if (session.current) {
      const own = session.current;
      session.current = null;
      setRecording(false);
      setTake(await own.stop());
      return;
    }
    onQuiet();
    player.current?.pause();
    setProblem('');
    try {
      const own = await record((level) => setLevels((all) => [...all, level]));
      if (gone.current) return own.cancel();
      session.current = own;
      setTake(null);
      setLevels([]);
      setRecording(true);
    } catch (error) {
      console.error(error);
      setProblem('麥克風打不開。請在瀏覽器的網站設定允許使用麥克風。');
    }
  };

  return (
    <div class="shadow">
      {children}
      <div class="wave" aria-hidden="true" data-on={recording}>{squeeze(levels).map((level, at) => <i key={at} style={{ '--level': Math.max(0.06, level) }} />)}</div>
      <div class="shadow-keys">
        <button type="button" class="second" onClick={() => { player.current?.pause(); onOriginal(); }}>原音{seconds !== null && <small>{seconds.toFixed(1)} 秒</small>}</button>
        <button type="button" class="mic" aria-label={recording ? '停止錄音' : '錄音'} data-on={recording} onClick={() => void toggle()}><Icon name={recording ? 'stop' : 'mic'} /></button>
        <button type="button" class="second" disabled={!take} onClick={() => { onQuiet(); if (player.current) { player.current.currentTime = 0; void player.current.play(); } }}>我的{take && <small>{take.seconds.toFixed(1)} 秒</small>}</button>
      </div>
      {take && <audio ref={player} src={take.url} />}
      {problem && <p class="problem" role="alert">{problem}</p>}
    </div>
  );
}
