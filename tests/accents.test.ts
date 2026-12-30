import { expect, it } from 'vitest';
import { another, byAccent, MIXES, regionOf } from '../src/speech/accents';
import { sortVoices } from '../src/speech/gemini-voice';

const v = (name: string, lang: string) => ({ name, lang, localService: true, voiceURI: name });

it('認得兩種地區寫法；只寫 en 的算其他', () => {
  expect(regionOf(v('a', 'en_AU'))).toBe('AU');
  expect(regionOf(v('a', 'en-za'))).toBe('ZA');
  expect(regionOf(v('a', 'en'))).toBe('');
});

it('裝置語音按口音分組，沒有的口音不列', () => {
  expect(byAccent([v('in', 'en-IN'), v('gb', 'en-GB'), v('ng', 'en-NG'), v('au', 'en-AU')]).map((group) => [group.label, group.voices.map((voice) => voice.name)]))
    .toEqual([['英國', ['gb']], ['澳洲', ['au']], ['印度', ['in']], ['其他', ['ng']]]);
});

it('換口音時不和上一次一樣；只有一種就用那種', () => {
  for (const random of [0, 0.3, 0.6, 0.99]) expect(another(['GB', 'AU', 'IN'], 'AU', () => random)).not.toBe('AU');
  expect(another(['GB'], 'GB')).toBe('GB');
  expect(another([], undefined)).toBeUndefined();
});

it('Gemini 聲音庫依口音分類，不收自製聲音和其他語言', () => {
  expect(sortVoices([
    { id: 'a', language_code: 'en-AU', region_code: 'AU' },
    { id: 'b', language_code: 'en-US', region_code: 'US', accent: 'South African' },
    { id: 'c', language_code: 'en', region_code: 'IN' },
    { id: 'd', language_code: 'fr-CA', region_code: 'CA' },
    { id: 'e', language_code: 'en-GB', type: 'prompted' },
    { language_code: 'en-GB' },
  ])).toEqual({ AU: ['a'], ZA: ['b'], IN: ['c'] });
});

it('口音輪流：雅思只有英澳紐美，全部有八種', () => {
  expect(MIXES.exam).toEqual(['GB', 'AU', 'NZ', 'US']);
  expect(MIXES.mix).toHaveLength(8);
  expect(MIXES['bf_emma']).toBeUndefined();
});
