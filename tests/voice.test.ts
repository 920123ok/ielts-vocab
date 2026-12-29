import { expect, it } from 'vitest';
import { englishVoices, pickVoice } from '../src/speech/voice';

const v = (name: string, lang: string, localService = true) => ({ name, lang, localService, voiceURI: name });

it('英式優先於美式', () => expect(pickVoice([v('us', 'en-US'), v('gb', 'en-GB')])?.name).toBe('gb'));
it('認得安卓的 en_GB', () => expect(pickVoice([v('us', 'en_US'), v('gb', 'en_GB')])?.name).toBe('gb'));
it('同為英式時選裝置內建的', () =>
  expect(pickVoice([v('net', 'en-GB', false), v('local', 'en-GB')])?.name).toBe('local'));
it('需要網路的英式仍優先於內建美式', () =>
  expect(pickVoice([v('us', 'en-US'), v('gb', 'en-GB', false)])?.name).toBe('gb'));
it('沒有英式時用其他英文', () => expect(pickVoice([v('zh', 'zh-TW'), v('au', 'en-AU')])?.name).toBe('au'));
it('沒有英文語音時回傳 null', () => expect(pickVoice([v('zh', 'zh-TW')])).toBeNull());

it('用指定的語音', () => expect(pickVoice([v('gb', 'en-GB'), v('us', 'en-US')], 'us')?.name).toBe('us'));
it('指定的語音不在這台裝置時改用英式', () => expect(pickVoice([v('us', 'en-US'), v('gb', 'en-GB')], '別台的')?.name).toBe('gb'));
it('清單只留英文，英式在前', () =>
  expect(englishVoices([v('zh', 'zh-TW'), v('us', 'en-US'), v('gb', 'en-GB')]).map((x) => x.name)).toEqual(['gb', 'us']));
