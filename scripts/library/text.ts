import { Converter } from 'opencc-js/cn2t';

/** 空白、註腳編號、圖號整理掉。文章庫不放圖，留著「(Figure 1)」只會讓人找不到圖。 */
export function tidy(text: string): string {
  return text
    .replace(/[\u200b\u200e\u200f\u2060\ufeff\u00ad]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*\((?:see\s+)?(?:Figures?|Figs?\.?|Table|Box)\s*\d+[^()]{0,24}\)/gi, '')
    .replace(/\s*\[\d+(?:\s*[,–-]\s*\d+)*\]/g, '')
    .replace(/\s*\[[^[\]]*https?:[^[\]]*\]/g, '') // 夾在句子裡的出處
    .replace(/\s+([.,;:!?)\]”])/g, '$1')
    .replace(/([a-z]{2}[.!?])(?!Net|Com|Org)([A-Z][a-z])/g, '$1 $2')
    .replace(/([,.!?]”)([a-z])/gi, '$1 $2')
    .trim();
}

const convert = Converter({ from: 'cn', to: 'tw' });
const segmenter = new Intl.Segmenter('zh-Hans', { granularity: 'word' });

/** 斷詞之後少了上下文而轉錯的字。 */
const REPAIR: [RegExp, string][] = [
  [/鍾(?![愛情])/g, '鐘'],
  [/巖/g, '岩'],
  [/喂(?=[食養奶飽])/g, '餵'],
  [/制備/g, '製備'],
  [/錄制/g, '錄製'],
  [/痊愈/g, '痊癒'],
  [/借由/g, '藉由'],
  [/松手/g, '鬆手'],
  [/([一二兩三四五六七八九十幾數每上下本這\d]\s?)周(?![圍長年邊])/g, '$1週'],
];

/** 台灣不這樣說的詞。只收意思固定的；「質量」「通過」這種有兩種意思的不動。 */
const TERMS = new Map(
  `信息 資訊,智能手機 智慧型手機,智能 智慧,網絡 網路,信號 訊號,圖像 影像,激活 活化,視頻遊戲 電玩遊戲,電子遊戲 電玩遊戲,視頻 影片,傳感器 感測器,社交媒體 社群媒體,社交網路 社群網路,
  通信 通訊,氨基酸 胺基酸,屏幕 螢幕,界面 介面,創建 建立,搜索 搜尋,激光 雷射,塑料 塑膠,概率 機率,幾率 機率,軟件 軟體,硬件 硬體,用戶 使用者,納米 奈米,白細胞 白血球,紅細胞 紅血球,算法 演算法,
  打印 列印,胰腺 胰臟,默認 預設,痴呆症 失智症,癡呆症 失智症,血紅蛋白 血紅素,硅 矽,阿司匹林 阿斯匹靈,公元 西元,前列腺 攝護腺,短信 簡訊,全球變暖 全球暖化,計算機程序 電腦程式,計算機 電腦,互聯網 網際網路,
  出租車 計程車,公交車 公車,土豆 馬鈴薯,西紅柿 番茄,酸奶 優格,菠蘿 鳳梨,獼猴桃 奇異果,牛油果 酪梨,三文魚 鮭魚,金槍魚 鮪魚,宇航員 太空人,航天員 太空人,航天飛機 太空梭,航天器 太空載具,空間站 太空站,等離子體 電漿,
  反饋 回饋,硬盤 硬碟,光盤 光碟,博客 部落格,鏈接 連結,在線 線上,雲計算 雲端運算,編程 寫程式,代碼 程式碼,鼠標 滑鼠,數碼 數位,莫扎特 莫札特,馬里奧 瑪利歐,馬裡奧 瑪利歐,諾裡 諾里,
  沙特阿拉伯 沙烏地阿拉伯,意大利 義大利,哥斯達黎加 哥斯大黎加,危地馬拉 瓜地馬拉,新西蘭 紐西蘭,肯尼亞 肯亞,坦桑尼亞 坦尚尼亞,埃塞俄比亞 衣索比亞,尼日利亞 奈及利亞,索馬里 索馬利亞,也門 葉門,卡塔爾 卡達,馬爾代夫 馬爾地夫,
  悉尼 雪梨,澳大利亞 澳洲,乍得 查德,克羅地亞 克羅埃西亞,老撾 寮國,迪拜 杜拜,阿聯酋 阿拉伯聯合大公國,厄瓜多爾 厄瓜多,烏茲別克斯坦 烏茲別克,塞浦路斯 賽普勒斯,莫桑比克 莫三比克,津巴布韋 辛巴威,盧旺達 盧安達`
    .split(',')
    .map((pair) => pair.trim().split(' ') as [string, string]),
);
const TERM = new RegExp([...TERMS.keys()].join('|'), 'g');

const FULL: Record<string, string> = { ',': '，', ':': '：', ';': '；', '?': '？', '!': '！', '.': '。' };
const HAN = '\\p{Script=Han}」』）》';

/** 簡體譯文轉成台灣繁體，夾在中文裡的半形標點換成全形。 */
export function toTaiwan(text: string): string {
  let result = [...segmenter.segment(text.replace(/\s+/g, ' '))].map(({ segment }) => convert(segment)).join('');
  for (const [pattern, value] of REPAIR) result = result.replace(pattern, value);
  return result
    .replace(TERM, (term) => TERMS.get(term)!)
    .replace(/\s*[(（]\s*圖\s*\d+[^()（）]*[)）]/g, '')
    .replace(/[“”"]([^“”"]*\p{Script=Han}[^“”"]*)[“”"]/gu, '「$1」')
    .replace(/\s*[—–]\s*[—–]\s*/g, '——')
    .replace(/\(\s*(?=\p{Script=Han})([^()]*)\)/gu, '（$1）')
    .replace(new RegExp(`(?<=[${HAN}])\\s*([,:;?!.])(?!\\d)\\s*`, 'gu'), (_, mark: string) => FULL[mark]!)
    .replace(/(?<=[，。：；？！（）、「」])\s+|\s+(?=[，。：；？！（）、「」])/g, '')
    .trim();
}
