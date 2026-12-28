import { canSpeak, speak } from '../speech/speak';

export function SpeakButton({ text, label }: { text: string; label: string }) {
  if (!canSpeak) return null;
  return (
    <button type="button" class="speak" aria-label={label} onClick={() => speak(text)}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" />
      </svg>
    </button>
  );
}
