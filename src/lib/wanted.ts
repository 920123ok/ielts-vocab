import { setPrefs, type Prefs } from './prefs';

let wanted = '';

/** 從別的畫面打開「讀寫」的某一格。 */
export function openShelf(shelf: Prefs['shelf']): void {
  setPrefs({ shelf });
  location.hash = '#/read';
}

/** 從別的畫面打開文章庫的一篇文章。 */
export function openArticle(id: string): void {
  wanted = id;
  openShelf('library');
}
/** 文章庫一出現就來領，領過就清掉。 */
export function takeWanted(): string {
  const id = wanted;
  wanted = '';
  return id;
}
