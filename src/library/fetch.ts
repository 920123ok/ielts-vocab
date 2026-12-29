import type { LibraryArticle, LibraryIndex } from './types';
import type { WordIndex } from './word-index';

/** 先存在裝置上的目錄，由 service worker 快取；離線時用上次的。 */
const load = async <T>(name: string): Promise<T> => {
  const response = await fetch(`${import.meta.env.BASE_URL}library/${name}.json`);
  if (!response.ok) throw new Error(`讀不到 ${name}：${response.status}`);
  return response.json() as Promise<T>;
};

export const loadIndex = () => load<LibraryIndex>('index');
export const loadWordIndex = () => load<WordIndex>('words');
export const loadArticle = (id: string) => load<LibraryArticle>(id);
