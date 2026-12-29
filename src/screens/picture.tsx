/** 單字卡和文章旁邊的小圖，只幫助聯想，讀螢幕軟體不用唸。 */
export function Picture({ name, size }: { name: string; size: number }) {
  return <img class="art" src={`${import.meta.env.BASE_URL}pics/${name}.webp`} alt="" width={size} height={size} loading="lazy" draggable={false} />;
}
