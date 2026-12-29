import { useEffect, useState } from 'preact/hooks';

/** Chrome 內建的翻譯，在本機跑，不花 Gemini 用量，文字也不會傳出去。 */
interface Languages {
  sourceLanguage: string;
  targetLanguage: string;
}
interface LocalTranslator {
  translate: (text: string) => Promise<string>;
}
interface TranslatorApi {
  availability: (languages: Languages) => Promise<'available' | 'downloadable' | 'downloading' | 'unavailable'>;
  create: (options: Languages & { monitor?: (target: EventTarget) => void }) => Promise<LocalTranslator>;
}
const PAIR: Languages = { sourceLanguage: 'en', targetLanguage: 'zh-Hant' };
const api = (): TranslatorApi | undefined => (globalThis as { Translator?: TranslatorApi }).Translator;

let ready: Promise<LocalTranslator> | null = null;

/** 第一次會下載語言檔，一定要在按按鈕時呼叫；progress 收到 0 到 1。 */
export async function translate(text: string, progress?: (done: number) => void): Promise<string> {
  ready ??= api()!.create({ ...PAIR, monitor: (target) => target.addEventListener('downloadprogress', (event) => progress?.((event as ProgressEvent).loaded)) });
  try {
    return await (await ready).translate(text);
  } catch (error) {
    ready = null;
    throw error;
  }
}

/** 這個瀏覽器能不能在本機翻成繁體中文。 */
export function useCanTranslate(): boolean {
  const [can, setCan] = useState(false);
  useEffect(() => {
    let alive = true;
    void api()?.availability(PAIR).then((state) => alive && setCan(state !== 'unavailable'), console.warn);
    return () => {
      alive = false;
    };
  }, []);
  return can;
}
