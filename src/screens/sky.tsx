import type { TargetedInputEvent } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { RIDGES } from '../data/ridges';
import { feel } from '../lib/feel';
import { applyLook, clockLabel, DAY_END, DAY_START, dayMinutes, skyHours, type Look } from '../lib/look';
import { useNow } from '../lib/now';
import { setPrefs, usePrefs } from '../lib/prefs';

const STEP = 30;
/** 開燈至少四小時，太陽才整顆放得下。 */
const GAP = 4 * 60;
const TICKS = [6, 9, 12, 15, 18, 21, 24, 27];
/** 小圓點星 [x, y, 大小]，和有芒的星 [x, y, 大小, 轉幾度]：大的四芒，小的六芒。 */
const DOTS = [[7, 14, 1], [22, 40, 0.8], [30, 8, 1.2], [44, 30, 0.8], [92, 12, 1.2], [128, 30, 1], [166, 10, 1.3], [204, 24, 1], [240, 12, 1.2], [272, 34, 1], [296, 9, 1], [306, 42, 0.8], [330, 6, 0.8], [362, 46, 0.9], [378, 9, 1.2], [394, 38, 0.8]];
const SPARKS = [[14, 27, 9, 0], [37, 17, 4.5, 14], [28, 44, 4, 6], [112, 20, 8, 0], [150, 42, 4.5, 10], [222, 34, 8, 0], [262, 14, 4.5, 8], [288, 26, 4.5, 10], [336, 47, 8, 0], [372, 38, 4, 12], [389, 24, 4.5, 18]];
const SIX = 'M0.00 -1.00L0.10 -0.17L0.87 -0.50L0.20 0.00L0.87 0.50L0.10 0.17L0.00 1.00L-0.10 0.17L-0.87 0.50L-0.20 0.00L-0.87 -0.50L-0.10 -0.17Z';
const FOUR = 'M0 -1Q0.09 -0.09 1 0Q0.09 0.09 0 1Q-0.09 0.09 -1 0Q-0.09 -0.09 0 -1Z';
const share = (minutes: number) => (minutes - DAY_START) / (DAY_END - DAY_START);

/** 同一片山畫兩份：color-scheme 讓一份用這個配色的亮色，一份用暗色。遠山淡、近山深，山腳有霧。 */
function Scene({ kind, theme }: { kind: 'day' | 'night'; theme: Look['theme'] }) {
  return (
    <div class={`scene ${kind}`} data-theme={theme} aria-hidden="true">
      {kind === 'night' && (
        <svg class="stars" viewBox="0 0 400 200" preserveAspectRatio="xMidYMin slice">
          <radialGradient id="spark"><stop stop-color="#ffffff" /><stop offset="0.22" stop-color="#fdeed3" /><stop offset="1" stop-color="#fdeed3" stop-opacity="0" /></radialGradient>
          {DOTS.map(([x, y, r]) => <circle key={x} cx={x} cy={y! * 2} r={r! * 1.2} />)}
          {SPARKS.map(([x, y, size, turn]) => <path key={x} class="spark" transform={`translate(${x} ${y! * 2}) rotate(${turn}) scale(${size})`} d={size! > 6 ? FOUR : SIX} fill="url(#spark)" />)}
        </svg>
      )}
      {kind === 'day' ? <><i class="dusk" /><i class="sun" /></> : <i class="moon">
          <svg viewBox="0 0 24 24">
            <linearGradient id="moon" x1="0.15" y1="0.2" x2="0.75" y2="1"><stop stop-color="#fffaf0" /><stop offset="0.55" stop-color="#fbe6c2" /><stop offset="1" stop-color="#e3b98a" /></linearGradient>
            <path d="M12 2a7.4 7.4 0 0 0 10 10A10 10 0 1 1 12 2z" fill="url(#moon)" />
          </svg>
        </i>}
      <svg class="ridges" viewBox="0 0 400 100" preserveAspectRatio="none">
        {RIDGES.map((path, index) => (
          <g key={index} style={{ '--depth': `${(index / (RIDGES.length - 1)) * 100}%` }}>
            <linearGradient id={`${kind}-${index}`} x1="0" y1="0" x2="0" y2="1"><stop class="crest" /><stop class="mist" offset="1" /></linearGradient>
            <path d={path} fill={`url(#${kind}-${index})`} />
          </g>
        ))}
      </svg>
    </div>
  );
}

/** 一天的天空：左右拉兩根把手，決定幾點開燈、幾點關燈。 */
export function Sky() {
  const { look } = usePrefs();
  const last = useRef(0);
  const now = useNow();
  /** 拉到的鐘點；放手後停在那裡，下次進來才回到現在。 */
  const [held, setHeld] = useState<number>();
  const [pulling, setPulling] = useState(false);
  const { sun, time, moon } = skyHours(look, dayMinutes(now), held);
  const move = (which: 'on' | 'off') => (event: TargetedInputEvent<HTMLInputElement>) => {
    const wanted = Number(event.currentTarget.value);
    const value = which === 'on' ? Math.min(wanted, look.off - GAP) : Math.max(wanted, look.on + GAP);
    setHeld(value);
    setPulling(true);
    event.currentTarget.value = String(value); // 推到另一根把手旁邊就停住
    if (value === look[which]) return;
    const next: Look = { ...look, [which]: value, mode: 'system', auto: 'clock' };
    setPrefs({ look: next });
    applyLook(next);
    // 每過一格輕輕一下；拉很快時不要連成一長串
    if (event.timeStamp - last.current > 40) {
      last.current = event.timeStamp;
      feel('tap');
    }
  };
  const handle = (which: 'on' | 'off', label: string) => (
    <input
      type="range" min={DAY_START} max={DAY_END} step={STEP} value={look[which]} aria-label={label} aria-valuetext={clockLabel(look[which])}
      onInput={move(which)} onChange={() => setPulling(false)}
    />
  );
  return (
    <div class="sky" data-feel="own" style={{ '--on': share(look.on), '--off': share(look.off), '--sun': sun, '--time': time, '--moon': moon }} data-held={pulling}>
      <div class="view">
        <Scene kind="night" theme={look.theme} />
        <Scene kind="day" theme={look.theme} />
        <i class="edge" aria-hidden="true" /><i class="edge end" aria-hidden="true" />
        {handle('on', '開燈時間')}
        {handle('off', '關燈時間')}
      </div>
      <div class="hours" aria-hidden="true">
        {TICKS.map((hour) => <span key={hour} data-lit={hour * 60 >= look.on && hour * 60 <= look.off} style={{ '--at': share(hour * 60) }}>{hour % 24}</span>)}
      </div>
      <p>{look.mode === 'system' && look.auto === 'clock' ? <><b>{clockLabel(look.on)}</b> 開燈，<b>{clockLabel(look.off)}</b> 關燈</> : '左右拉白色把手，決定幾點開燈、幾點關燈。'}</p>
    </div>
  );
}
