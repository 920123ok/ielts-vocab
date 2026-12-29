import { getPrefs } from '../lib/prefs';
import { speak, stopSpeaking, useSpeaking } from '../speech/speak';

/** show 有給時，喇叭旁邊寫字。 */
export function SpeakButton({ text, label, show, slow }: { text: string; label: string; show?: string; slow?: boolean }) {
  const speaking = useSpeaking(text);
  return (
    <button
      type="button"
      class="speak"
      data-speaking={speaking}
      aria-label={speaking ? '停止播放' : label}
      onClick={(event) => {
        event.stopPropagation(); // 放在卡片上時不要連帶翻面
        if (speaking) stopSpeaking();
        else void speak(text, undefined, slow ? { ...getPrefs(), slow } : undefined);
      }}
    >
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z" />
        <path class="wave" d="M15.5 9a4.2 4.2 0 0 1 0 6" />
        <path class="wave" d="M18 6.5a7.8 7.8 0 0 1 0 11" />
      </svg>
      {show}
    </button>
  );
}
