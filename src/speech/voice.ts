export type VoiceInfo = Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'localService' | 'voiceURI'>;

/** 有些安卓裝置回報 en_GB，統一成 en-gb。 */
const normalize = (lang: string) => lang.replace('_', '-').toLowerCase();

export const isBritish = (voice: Pick<VoiceInfo, 'lang'>) => normalize(voice.lang).startsWith('en-gb');

/** 英文語音清單：英式排前面，同口音時裝置內建的排前面，離線才有聲音。 */
export function englishVoices<T extends VoiceInfo>(voices: readonly T[]): T[] {
  const score = (voice: T) => (isBritish(voice) ? 2 : 0) + (voice.localService ? 1 : 0);
  return voices.filter((voice) => /^en(-|$)/.test(normalize(voice.lang))).sort((a, b) => score(b) - score(a));
}

/** 指定的語音不在這台裝置上時，改用排第一的。 */
export function pickVoice<T extends VoiceInfo>(voices: readonly T[], voiceURI?: string): T | null {
  const english = englishVoices(voices);
  return english.find((voice) => voice.voiceURI === voiceURI) ?? english[0] ?? null;
}
