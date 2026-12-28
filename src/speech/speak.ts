import { useEffect, useState } from 'preact/hooks';
import { pickVoice } from './voice';

const synth: SpeechSynthesis | undefined = window.speechSynthesis;

export const canSpeak = synth !== undefined;

export function speak(text: string): void {
  if (!synth) return;
  synth.cancel(); // 連點時只唸最後一次
  const utterance = new SpeechSynthesisUtterance(text);
  const voice = pickVoice(synth.getVoices());
  // 清單還沒載入時仍指定英式，讓系統自己挑
  utterance.lang = voice?.lang ?? 'en-GB';
  if (voice) utterance.voice = voice;
  utterance.rate = 0.9;
  synth.speak(utterance);
}

/** 語音清單是非同步載入的，載入後會更新。 */
export function useVoice(): SpeechSynthesisVoice | null {
  const [voice, setVoice] = useState(() => pickVoice(synth?.getVoices() ?? []));
  useEffect(() => {
    const update = () => setVoice(pickVoice(synth?.getVoices() ?? []));
    update();
    synth?.addEventListener('voiceschanged', update);
    return () => synth?.removeEventListener('voiceschanged', update);
  }, []);
  return voice;
}
