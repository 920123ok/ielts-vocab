import { useEffect, useState } from 'preact/hooks';
import { SEED_CARDS } from '../data/seed';
import { geminiKey, getPrefs } from '../lib/prefs';
import { createStore } from '../lib/store';
import { GEMINI_MESSAGE, GeminiError } from '../read/gemini';
import { ACCENTS, another, isAccent, regionOf, type AccentId } from './accents';
import { clipIndex, isClipVoice } from './clips';
import { englishVoices, pickVoice } from './voice';

const SLOW_RATE = 0.75;
const synth: SpeechSynthesis | undefined = window.speechSynthesis;
const clips = clipIndex(SEED_CARDS);
const player = new Audio();
let clipUrl: string | undefined;

// 目前在唸的文字，讓喇叭按鈕顯示動畫
let current: string | null = null;
const listeners = new Set<() => void>();
function setCurrent(text: string | null) {
  current = text;
  listeners.forEach((fn) => fn());
}

/** Gemini 語音唸不出來的原因，設定畫面會顯示；平常改用裝置語音，不打斷練習。 */
export const voiceProblem = createStore('');

/** 每次播放加一；較早的播放結束或失敗時不影響後來的。 */
let turn = 0;

export function stopSpeaking(): void {
  turn++;
  player.pause();
  synth?.cancel();
  setCurrent(null);
}

async function playClip(voice: string, file: string, slow: boolean, mine: number): Promise<void> {
  const response = await fetch(`${import.meta.env.BASE_URL}audio/${voice}/${file}`);
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  await playBlob(await response.blob(), slow, mine);
}

async function playBlob(blob: Blob, slow: boolean, mine: number): Promise<void> {
  if (mine !== turn) return;
  if (clipUrl) URL.revokeObjectURL(clipUrl);
  clipUrl = URL.createObjectURL(blob);
  player.src = clipUrl;
  player.playbackRate = slow ? SLOW_RATE : 1;
  player.onended = () => mine === turn && setCurrent(null);
  await player.play();
}

/** accent 有給時，用裝置上這種口音的語音。 */
function playSystem(text: string, voiceURI: string | undefined, slow: boolean, mine: number, accent?: AccentId): void {
  if (!synth) return setCurrent(null);
  const utterance = new SpeechSynthesisUtterance(text);
  const voices = englishVoices(synth.getVoices());
  const voice = voices.find((one) => accent && regionOf(one) === accent) ?? pickVoice(voices, voiceURI);
  // 清單還沒載入時仍指定英式，讓系統自己挑
  utterance.lang = voice?.lang ?? 'en-GB';
  if (voice) utterance.voice = voice;
  utterance.rate = slow ? SLOW_RATE : 0.95;
  utterance.onend = utterance.onerror = () => mine === turn && setCurrent(null);
  synth.speak(utterance);
}

let lastAccent: AccentId | undefined;
/** 每次換口音：有金鑰時八種都能用，沒有就換裝置上有的。 */
function mixed(): AccentId | undefined {
  const here = new Set(englishVoices(synth?.getVoices() ?? []).map(regionOf));
  const choices = ACCENTS.map(({ id }) => id).filter((id) => geminiKey.get() || here.has(id));
  return (lastAccent = another(choices, lastAccent));
}

/** voice 只在試聽時指定，平常用設定裡選的聲音。 */
export async function speak(text: string, voice = getPrefs().voice): Promise<void> {
  stopSpeaking();
  const mine = turn;
  setCurrent(text);
  const { slow } = getPrefs();
  const accent = voice === 'mix' ? mixed() : voice.startsWith('gemini:') && isAccent(voice.slice(7)) ? (voice.slice(7) as AccentId) : undefined;
  const who = voice.startsWith('my:') ? voice.slice(3) : accent;
  if (who) {
    const key = geminiKey.get();
    if (key) {
      try {
        const { geminiClip } = await import('./gemini-voice');
        const blob = await geminiClip(key, text, who);
        await playBlob(blob, slow, mine);
        voiceProblem.set('');
        return;
      } catch (error) {
        if (mine !== turn) return;
        console.warn('Gemini 語音唸不出來，改用系統語音', error);
        const gone = voice.startsWith('my:') && error instanceof GeminiError && ['failed', 'model'].includes(error.reason);
        voiceProblem.set(gone ? '這個聲音可能過期了，刪掉再做一次就好。' : error instanceof GeminiError ? GEMINI_MESSAGE[error.reason] : '聲音播不出來，請再試一次。');
      }
    }
    return playSystem(text, undefined, slow, mine, accent);
  }
  const file = clips.get(text);
  if (isClipVoice(voice) && file) {
    try {
      await playClip(voice, file, slow, mine);
      return;
    } catch (error) {
      if (mine !== turn) return;
      console.warn('錄音無法播放，改用系統語音', error);
    }
  }
  playSystem(text, voice.startsWith('system:') ? voice.slice(7) : undefined, slow, mine);
}

export function useSpeaking(text: string): boolean {
  const [speaking, setSpeaking] = useState(current === text);
  useEffect(() => {
    const update = () => setSpeaking(current === text);
    listeners.add(update);
    update();
    return () => void listeners.delete(update);
  }, [text]);
  return speaking;
}

/** 語音清單是非同步載入的，載入後會更新。 */
export function useSystemVoices(): SpeechSynthesisVoice[] {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    const update = () => setVoices(englishVoices(synth?.getVoices() ?? []));
    update();
    synth?.addEventListener('voiceschanged', update);
    return () => synth?.removeEventListener('voiceschanged', update);
  }, []);
  return voices;
}
