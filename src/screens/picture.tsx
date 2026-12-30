import { pictureOf } from '../lib/pics';
import { usePrefs } from '../lib/prefs';
import type { Card } from '../types';

/** 單字卡和文章旁邊的小圖，只幫助聯想，讀螢幕軟體不用唸。 */
export function Picture({ name, size }: { name: string; size: number }) {
  return <img class="art" src={`${import.meta.env.BASE_URL}pics/${name}.webp`} alt="" width={size} height={size} loading="lazy" draggable={false} />;
}

/** 卡片上的圖；設定裡可以關掉，免得變成提示。 */
export function CardPicture({ card }: { card: Card }) {
  const name = usePrefs().cardPics && pictureOf(card);
  return name ? <Picture name={name} size={72} /> : null;
}
