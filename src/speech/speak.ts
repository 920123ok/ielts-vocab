import { useEffect, useState } from 'preact/hooks';
import { SEED_CARDS } from '../data/seed';
import { geminiKey, getPrefs } from '../lib/prefs';
import { createStore } from '../lib/store';
import { GEMINI_MESSAGE, GeminiError } from '../read/gemini';
import { another, isAccent, MIXES, regionOf, type AccentId } from './accents';
import { streamPlayer, wake } from './pcm';
import { clipIndex, isClipVoice } from './clips';
import { englishVoices, pickVoice } from './voice';

const SLOW_RATE = 0.75;
const synth: SpeechSynthesis | undefined = window.speechSynthesis;
const clips = clipIndex(SEED_CARDS);
const player = new Audio();
let clipUrl: string | undefined;
/** 正在邊收邊播的聲音。 */
let streaming: ReturnType<typeof streamPlayer> | undefined;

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
  streaming?.stop();
  streaming = undefined;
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
/** 文字換了才換口音，同一個字再聽一次還是原本的，不必重做。 */
const chosen = new Map<string, AccentId | undefined>();
/** 每次換口音：有金鑰時都能用，沒有就換裝置上有的。 */
function mixed(text: string, accents: readonly AccentId[]): AccentId | undefined {
  const before = chosen.get(text);
  if (before && accents.includes(before)) return before;
  const here = new Set(englishVoices(synth?.getVoices() ?? []).map(regionOf));
  const choices = accents.filter((id) => geminiKey.get() || here.has(id));
  lastAccent = another(choices, lastAccent);
  chosen.set(text, lastAccent);
  if (chosen.size > 12) chosen.delete(chosen.keys().next().value!);
  return lastAccent;
}

function whoSpeaks(text: string, voice: string): { accent: AccentId | undefined; who: string | undefined } {
  const mix = MIXES[voice];
  const accent = mix ? mixed(text, mix) : voice.startsWith('gemini:') && isAccent(voice.slice(7)) ? (voice.slice(7) as AccentId) : undefined;
  return { accent, who: voice.startsWith('my:') ? voice.slice(3) : accent };
}

/** 先把等一下會聽的準備好，按下去就能播。失敗不吵人，真的要播時會再試。 */
export function prepare(texts: readonly string[]): void {
  const key = geminiKey.get();
  const { voice, readyVoice } = getPrefs();
  if (!key || !readyVoice || !navigator.onLine) return;
  for (const text of texts) {
    const { who } = whoSpeaks(text, voice);
    if (who) void import('./gemini-voice').then(({ geminiClip }) => geminiClip(key, text, who)).catch((error: unknown) => console.warn('發音沒有先準備好', error));
  }
}

/** voice 只在試聽時指定，平常用設定裡選的聲音。 */
export async function speak(text: string, voice = getPrefs().voice, { slow } = getPrefs()): Promise<void> {
  stopSpeaking();
  const mine = turn;
  setCurrent(text);
  const { accent, who } = whoSpeaks(text, voice);
  if (who) {
    const key = geminiKey.get();
    if (key) {
      const audio = wake();
      let live: ReturnType<typeof streamPlayer> | undefined;
      try {
        const { geminiClip } = await import('./gemini-voice');
        const blob = await geminiClip(key, text, who, (chunk) => {
          // 放慢時要等整段，放慢才不會變音調
          if (mine !== turn || slow || (!live && audio.state !== 'running')) return;
          live ??= streaming = streamPlayer(audio);
          live.push(chunk);
        });
        if (live) setTimeout(() => mine === turn && setCurrent(null), live.left());
        else await playBlob(blob, slow, mine);
        voiceProblem.set('');
        return;
      } catch (error) {
        if (mine !== turn) return;
        live?.stop();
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
