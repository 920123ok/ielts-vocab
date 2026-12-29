import { alignAnnotation, type Annotation, type RawAnnotation } from '../read/annotate';
import type { Book } from '../read/epub';

/** 自己寫的示範文章，附完整註解，沒有 Gemini 金鑰也能試用精讀。 */
export const SAMPLE_ID = 'sample-car-parks';

type Hard = RawAnnotation['hard'][number];
interface Paragraph {
  text: string;
  /** 格式和 RawAnnotation.units 相同，用分號隔開。 */
  units: string;
  hard?: Hard[];
}

const PARAGRAPHS: Paragraph[] = [
  {
    text: 'On a hot afternoon, a car park can feel far warmer than the garden next door. Asphalt absorbs heat all day and releases it slowly after dark, which is why city centres often stay uncomfortable well into the night.',
    units: 'On|在（某個時候）; a hot afternoon|一個炎熱的下午; a|一座; car park|停車場（英式說法，美式是 parking lot）; can|可能會; feel|讓人感覺; far|（加強比較級）……得多; warmer|更熱的; than|比; the garden|花園; next door|隔壁的; *Asphalt|柏油|n.; *absorbs|吸收（熱）|v.; heat|熱; all day|一整天; and|然後; *releases|釋放出來|v.; it|它，指熱; slowly|慢慢地; after dark|天黑以後; which is why|這就是為什麼; city centres|市中心; often|常常; stay|一直維持; uncomfortable|不舒服的; *well into the night|直到深夜，well 在這裡加強「很久」|片語',
    hard: [{
      level: 'B2',
      s: 'Asphalt absorbs heat all day and releases it slowly after dark, which is why city centres often stay uncomfortable well into the night.',
      zh: '柏油整天吸熱，天黑後才慢慢釋放，所以市中心常常到深夜還是悶熱難受。',
      parts: [
        { label: '前因', en: 'Asphalt absorbs heat all day and releases it slowly after dark', note: '柏油整天吸熱，入夜後慢慢放熱' },
        { label: '連接', en: 'which is why', note: 'which 指前面整件事' },
        { label: '結果', en: 'city centres often stay uncomfortable well into the night', note: '市中心常常到深夜還是不舒服' },
      ],
    }],
  },
  {
    text: 'Some councils have begun to tear up unused car parks and plant trees in their place. What was once dismissed as a costly experiment is now seen as one of the cheapest ways to mitigate extreme heat.',
    units: 'Some|有些; *councils|地方議會、市政當局|n.; have begun to|已經開始; *tear up|挖掉、拆掉（路面）|片語; unused|沒在使用的; car parks|停車場; and|並且; plant|種; trees|樹; *in their place|在原來的位置，their 指停車場|片語; What|……的事物（帶出整個主詞）; was once|曾經; *dismissed as|被當成……而不受重視|片語; a|一個; *costly|昂貴的|adj.; experiment|實驗; is now|如今; seen as|被視為; one of|其中之一; the cheapest|最便宜的; ways|方法; to|用來; *mitigate|緩解、減輕|v.; *extreme heat|極端高溫|n.',
    hard: [{
      level: 'C1',
      s: 'What was once dismissed as a costly experiment is now seen as one of the cheapest ways to mitigate extreme heat.',
      zh: '這種做法曾被當成昂貴的實驗，沒人重視，如今卻被視為緩解極端高溫最省錢的方法之一。',
      parts: [
        { label: '主詞', en: 'What was once dismissed as a costly experiment', note: '曾被當成昂貴實驗的那種做法。What 子句整個當主詞' },
        { label: '動詞', en: 'is now seen as', note: '如今被視為' },
        { label: '補語', en: 'one of the cheapest ways', note: '最省錢的方法之一' },
        { label: '修飾', en: 'to mitigate extreme heat', note: '用來緩解極端高溫，說明 ways' },
      ],
    }],
  },
  {
    text: 'Residents, however, are not always convinced: fewer spaces may mean longer walks, and shopkeepers worry that customers will go elsewhere.',
    units: '*Residents|居民|n.; however|不過; are|（be 動詞）; not always|不一定; *convinced|信服的、被說服的|adj.; fewer|更少的; spaces|停車位; may mean|可能代表; longer walks|要走更遠; and|而且; *shopkeepers|店家老闆|n.; worry|擔心; that|（帶出擔心的內容）; customers|客人; will go|會去; *elsewhere|別的地方|adv.',
  },
];

export const SAMPLE: Book = {
  title: 'Why cities are digging up their car parks',
  author: '示範文章',
  chapters: [{ title: 'Why cities are digging up their car parks', blocks: PARAGRAPHS.map(({ text }) => ({ kind: 'text', text })) }],
};

export const SAMPLE_NOTES: Annotation[] = PARAGRAPHS.map(({ text, units, hard = [] }) =>
  alignAnnotation(text, {
    units: units.split('; '),
    hard,
  }),
);
