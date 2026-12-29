import { ALL_PICS, PIC_NAMES } from '../../src/lib/pics.ts';
import type { Topic } from '../../src/types.ts';

/** 太常見或意思太多的關鍵字，拿來配圖會配到不相干的。 */
const VAGUE = new Set(`
the and for with not from into over out off back new old good bad big small little high low long short first last right left front open close closed
one two three all any some more most many much make made get got give take put set use used way ways time times day days week month year years today now soon late early
person people man woman men women human body face hand hands head life living world country place thing things part side point line end start stop turn move moving
work working job play playing game games call sign symbol mark number letter word words name question answer yes okay well very just like love want need
see look watch show find found know think thinking feel feeling say saying said tell talk speak help try keep hold run running walk walking stand sit fall fast slow hard
hot cold warm cool light dark black white red blue green yellow orange purple pink brown grey gold silver colour color
sad happy angry fun funny nice great best wow cute pretty crazy weird sorry please thanks thank hello bye
free full empty clean dirty dry wet wild fresh dead die death lost miss mad smart strong weak rich poor
group family friend friends home house building room door road street town city car travel trip food eat eating drink drinking meal cook cooking
object tool tools item nature animal animals plant plants weather activity sport equipment machine device system power energy air water land area field
that this what when where who how why has have had was were are can will may must should
can't cannot test match date order change changes check charge current state states ground cell cells face mouth lip skin
`.trim().split(/\s+/));

/** 找不到貼切的圖時，用這些看得出主題的。 */
const TOPIC_PICS: Record<Topic, string> = {
  教育: 'graduation-cap school pencil notebook books backpack memo open-book student teacher spiral-notepad crayon straight-ruler bookmark-tabs',
  環境: 'deciduous-tree herb four-leaf-clover evergreen-tree potted-plant national-park globe-showing-asia-australia seedling leaf-fluttering-in-wind mountain sunrise-over-mountains rainbow cloud',
  科技: 'gear laptop satellite test-tube magnet desktop-computer rocket electric-plug microscope nut-and-bolt telescope floppy-disk alembic',
  健康: 'stethoscope hospital red-heart health-worker medical-symbol green-salad red-apple pill dna flexed-biceps petri-dish thermometer adhesive-bandage',
  社會: 'busts-in-silhouette houses newspaper megaphone balance-scale ballot-box-with-ballot handshake cityscape classical-building speech-balloon',
  經濟: 'coin chart-increasing money-bag bank shopping-cart credit-card factory bar-chart briefcase receipt package',
  文化: 'performing-arts framed-picture artist-palette scroll musical-notes classical-building film-frames drum books crown ticket',
};

const tokens = (text: string) => (text.toLowerCase().match(/[a-z]+/g) ?? []).map(singular);
/** 只處理複數，bees 要對得上 bee。 */
function singular(word: string): string {
  if (word.length < 4 || /(?:ss|us|is)$/.test(word)) return word;
  if (/ies$/.test(word)) return `${word.slice(0, -3)}y`;
  if (/(?:ch|sh|x|ss)es$/.test(word)) return word.slice(0, -2);
  return word.replace(/s$/, '');
}

const KEYS = ALL_PICS.map(({ name, tags }) => {
  const own = new Set(name.split('-').map(singular));
  return { name, own, tags: new Set(tags.map(singular).filter((tag) => !own.has(tag))) };
});
const FREQUENCY = new Map<string, number>();
for (const { own, tags } of KEYS) for (const key of new Set([...own, ...tags])) FREQUENCY.set(key, (FREQUENCY.get(key) ?? 0) + 1);
/** 很多張圖都有的關鍵字比較沒用。 */
const rarity = (key: string) => (VAGUE.has(key) || key.length < 3 ? 0 : Math.log(ALL_PICS.length / FREQUENCY.get(key)!));

/** 低於這個分數多半是湊巧對上，看起來不相干。 */
const RELEVANT = 9;

/** 替文章挑圖：標題裡的字最重要，其次是內文一直出現的字。used 記每張圖用過幾次，用過的往後排。 */
export function choosePicture({ title, text, topic }: { title: string; text: string; topic: Topic }, used: ReadonlyMap<string, number>): string {
  const weight = new Map<string, number>();
  const counts = new Map<string, number>();
  for (const word of tokens(text)) counts.set(word, (counts.get(word) ?? 0) + 1);
  for (const [word, count] of counts) if (count > 3) weight.set(word, Math.log2(count) - 1);
  for (const word of new Set(tokens(title))) weight.set(word, (weight.get(word) ?? 0) + 3);

  const times = (name: string) => used.get(name) ?? 0;
  let best = { name: '', score: 0 };
  for (const { name, own, tags } of KEYS) {
    let score = 0;
    for (const key of own) score += (weight.get(key) ?? 0) * rarity(key) * (1 / own.size + 0.3);
    for (const key of tags) score += (weight.get(key) ?? 0) * rarity(key) * 0.5;
    // 表情臉放在文章旁邊看不出主題
    if (own.has('face')) score *= 0.4;
    score /= (1 + times(name)) ** 1.2;
    if (score > best.score) best = { name, score };
  }
  if (best.score >= RELEVANT) return best.name;
  return TOPIC_PICS[topic].split(' ').filter((name) => PIC_NAMES.has(name)).sort((a, b) => times(a) - times(b))[0]!;
}
