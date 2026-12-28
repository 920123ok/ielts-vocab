export type VoiceInfo = Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'localService'>;

/** 有些安卓裝置回報 en_GB，統一成 en-gb。 */
const normalize = (lang: string) => lang.replace('_', '-').toLowerCase();

export const isBritish = (voice: VoiceInfo) => normalize(voice.lang).startsWith('en-gb');

/** 英式優先，其次任何英文；同口音時選裝置內建的，離線才有聲音。 */
export function pickVoice<T extends VoiceInfo>(voices: readonly T[]): T | null {
  const score = (voice: T) => (isBritish(voice) ? 2 : 0) + (voice.localService ? 1 : 0);
  const english = voices.filter((voice) => /^en(-|$)/.test(normalize(voice.lang)));
  return english.reduce<T | null>((best, v) => (!best || score(v) > score(best) ? v : best), null);
}
