import { CEFR } from '../data/cefr.ts';

export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type CefrLevel = (typeof CEFR_LEVELS)[number];

const LEVEL = new Map<string, CefrLevel>(CEFR_LEVELS.flatMap((level) => CEFR[level].split(' ').map((word) => [word, level] as const)));

/** 原形:不規則變化。規則變化用字尾推，不列在這裡。 */
const IRREGULAR = `
be:am,is,are,was,were,been,being have:has,had do:does,did,done go:went,gone,goes arise:arose,arisen awake:awoke,awoken bear:bore,borne,born beat:beaten
become:became begin:began,begun bend:bent bet:bet bind:bound bite:bit,bitten bleed:bled blow:blew,blown break:broke,broken breed:bred bring:brought build:built
burn:burnt buy:bought catch:caught choose:chose,chosen cling:clung come:came creep:crept deal:dealt dig:dug draw:drew,drawn dream:dreamt drink:drank,drunk
drive:drove,driven dwell:dwelt eat:ate,eaten fall:fell,fallen feed:fed feel:felt fight:fought find:found flee:fled fling:flung fly:flew,flown forbid:forbade,forbidden
foresee:foresaw,foreseen forget:forgot,forgotten forgive:forgave,forgiven freeze:froze,frozen get:got,gotten give:gave,given grind:ground grow:grew,grown hang:hung hear:heard
hide:hid,hidden hold:held keep:kept kneel:knelt know:knew,known lay:laid lead:led lean:leant leap:leapt learn:learnt leave:left lend:lent lie:lain light:lit lose:lost make:made
mean:meant meet:met mistake:mistook,mistaken overcome:overcame pay:paid prove:proven ride:rode,ridden ring:rang,rung rise:rose,risen run:ran say:said see:saw,seen seek:sought
sell:sold send:sent sew:sewn shake:shook,shaken shine:shone shoot:shot show:shown shrink:shrank,shrunk sing:sang,sung sink:sank,sunk sit:sat sleep:slept slide:slid smell:smelt
speak:spoke,spoken speed:sped spell:spelt spend:spent spill:spilt spin:spun spoil:spoilt spring:sprang,sprung stand:stood steal:stole,stolen stick:stuck sting:stung strike:struck,stricken
strive:strove,striven swear:swore,sworn sweep:swept swell:swollen swim:swam,swum swing:swung take:took,taken teach:taught tear:tore,torn tell:told think:thought throw:threw,thrown
tread:trod,trodden understand:understood undergo:underwent,undergone undertake:undertook,undertaken wake:woke,woken wear:wore,worn weave:wove,woven weep:wept win:won wind:wound
withdraw:withdrew,withdrawn withstand:withstood write:wrote,written
child:children man:men woman:women foot:feet tooth:teeth goose:geese mouse:mice person:people ox:oxen life:lives wife:wives knife:knives leaf:leaves half:halves shelf:shelves self:selves
wolf:wolves loaf:loaves thief:thieves calf:calves scarf:scarves crisis:crises analysis:analyses basis:bases hypothesis:hypotheses thesis:theses diagnosis:diagnoses phenomenon:phenomena
criterion:criteria bacterium:bacteria medium:media datum:data stimulus:stimuli nucleus:nuclei fungus:fungi cactus:cacti radius:radii index:indices matrix:matrices species:species
good:better,best bad:worse,worst far:farther,farthest,further,furthest little:less,least many:more,most
i:me,my,mine,myself you:your,yours,yourself,yourselves he:him,his,himself she:her,hers,herself it:its,itself we:us,our,ours,ourselves they:them,their,theirs,themselves this:these that:those who:whom,whose
will:would,'ll can:could shall:should may:might
`;
const BASE = new Map(IRREGULAR.trim().split(/\s+/).flatMap((entry) => {
  const [base = '', forms = ''] = entry.split(':');
  return forms.split(',').map((form) => [form, base] as const);
}));

const FORMS = new Map(IRREGULAR.trim().split(/\s+/).map((entry) => [entry.split(':')[0]!, entry.split(/[:,]/)] as const));

/** 不規則變化的所有形式，原形在最前面；規則變化的字是空的。 */
export const formsOf = (word: string): string[] => FORMS.get(word) ?? FORMS.get(BASE.get(word) ?? '') ?? [];

/** 可能的原形，最像的排前面。 */
export function* bases(word: string): Generator<string> {
  const irregular = BASE.get(word);
  if (irregular) yield irregular;
  const cut = (suffix: string, ...endings: string[]) =>
    word.endsWith(suffix) ? endings.map((ending) => word.slice(0, -suffix.length) + ending).filter((base) => base.length > 1) : [];
  /** stopped、bigger：去掉字尾後把重複的子音也去掉。 */
  const single = (suffix: string) => cut(suffix, '').filter((stem) => /([b-df-hj-np-tv-z])\1$/.test(stem)).map((stem) => stem.slice(0, -1));
  yield* cut('ies', 'y', 'ie');
  yield* cut('s', '');
  yield* cut('es', '');
  yield* cut('ied', 'y');
  yield* cut('ying', 'ie');
  for (const suffix of ['ed', 'ing', 'er', 'est']) {
    yield* cut(suffix, 'e', '');
    yield* single(suffix);
  }
  yield* cut('ier', 'y');
  yield* cut('iest', 'y');
  yield* cut('ily', 'y');
  yield* cut('ly', '', 'le');
  yield* cut('ally', '');
}

/** 表上查得到的原形；查不到就是字本身。 */
export function baseOf(word: string): string {
  if (LEVEL.has(word)) return word;
  for (const base of bases(word)) if (LEVEL.has(base)) return base;
  return word;
}

const CONTRACTION = /(?:n't|'(?:s|re|ve|ll|d|m))$/;

/** 這個字的 CEFR 等級；表上沒有（專有名詞、專業術語、罕用字）時是 null。 */
export function levelOf(input: string): CefrLevel | null {
  const word = input.toLowerCase().replace(/[’ʼ]/g, "'").replace(/‑/g, '-').replace(/^['-]+|['-]+$/g, '');
  const known = LEVEL.get(word);
  if (known) return known;
  if (/n't$|^cannot$/.test(word)) return 'A1';
  if (CONTRACTION.test(word)) return levelOf(word.replace(CONTRACTION, ''));
  for (const base of bases(word)) {
    const level = LEVEL.get(base);
    if (level) return level;
  }
  if (!word.includes('-')) return null;
  const parts = word.split('-').filter(Boolean).map(levelOf);
  if (parts.includes(null)) return null;
  return CEFR_LEVELS[Math.max(...parts.map((level) => CEFR_LEVELS.indexOf(level!)))]!;
}

/** 上色用：means（方法）B2、mean A1，文章裡多半是動詞變化，取簡單的那個。 */
export function easiestLevelOf(input: string): CefrLevel | null {
  const own = levelOf(input);
  const word = input.toLowerCase();
  if (!own || (!BASE.has(word) && !/(?:[^s]s|ed|ing)$/.test(word))) return own;
  const levels = [...bases(word)].flatMap((base) => LEVEL.get(base) ?? []);
  return CEFR_LEVELS[Math.min(CEFR_LEVELS.indexOf(own), ...levels.map((level) => CEFR_LEVELS.indexOf(level)))]!;
}
