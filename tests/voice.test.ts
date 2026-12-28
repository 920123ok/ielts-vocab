import { expect, it } from 'vitest';
import { pickVoice } from '../src/speech/voice';

const v = (name: string, lang: string, localService = true) => ({ name, lang, localService });

it('英式優先於美式', () => expect(pickVoice([v('us', 'en-US'), v('gb', 'en-GB')])?.name).toBe('gb'));
it('認得安卓的 en_GB', () => expect(pickVoice([v('us', 'en_US'), v('gb', 'en_GB')])?.name).toBe('gb'));
it('同為英式時選裝置內建的', () =>
  expect(pickVoice([v('net', 'en-GB', false), v('local', 'en-GB')])?.name).toBe('local'));
it('需要網路的英式仍優先於內建美式', () =>
  expect(pickVoice([v('us', 'en-US'), v('gb', 'en-GB', false)])?.name).toBe('gb'));
it('沒有英式時用其他英文', () => expect(pickVoice([v('zh', 'zh-TW'), v('au', 'en-AU')])?.name).toBe('au'));
it('沒有英文語音時回傳 null', () => expect(pickVoice([v('zh', 'zh-TW')])).toBeNull());
