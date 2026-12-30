import { createStore } from '../lib/store';

export interface MyVoice {
  /** Gemini 給的編號，voice_ 開頭，綁在金鑰的專案上。 */
  id: string;
  name: string;
  /** 在 Google AI Studio 做好、貼進來的；刪除時只從這裡拿掉，不動 Google 上的。 */
  linked?: boolean;
}
const KEY = 'my-voices';

function read(): MyVoice[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as MyVoice[];
  } catch {
    return [];
  }
}

/** 自己描述出來的聲音，只記在這台裝置。 */
export const myVoices = createStore(read());

export function setMyVoices(voices: MyVoice[]): void {
  myVoices.set(voices);
  localStorage.setItem(KEY, JSON.stringify(voices));
}

/** 點一下就填好的描述；都是口音和語氣，不指名真人。 */
export const IDEAS = [
  { name: '遊戲實況主', input: 'An energetic young American game streamer, fast, excited and casual, reacting live to the audience.' },
  { name: '印度科技頻道', input: 'A friendly Indian tech reviewer in his 30s with a natural Indian English accent, quick and enthusiastic.' },
  { name: '蘇格蘭大叔', input: 'A cheerful middle-aged man from Glasgow with a strong but understandable Scottish accent, relaxed and chatty.' },
  { name: '新加坡店員', input: 'A young Singaporean woman with a natural Singaporean English accent, brisk and helpful.' },
  { name: '新聞主播', input: 'A calm, authoritative British news presenter with a modern southern English accent, steady pace.' },
  { name: '可愛卡通', input: 'A tiny, high-pitched, playful cartoon cat character speaking clear English, bouncy and cute.' },
] as const;
