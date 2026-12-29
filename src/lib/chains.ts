import type { Card, OwnRoot } from '../types';
import { FAMILIES } from '../data/families';
import { PREFIXES, ROOTS } from '../data/roots';
import { bases, formsOf } from '../library/words';

export interface Part {
  text: string;
  /** 沒有解釋的字尾是空字串。 */
  zh: string;
  root: boolean;
}
export interface Link {
  word: string;
  zh: string;
  hint: string;
  parts: Part[];
}
export interface Root {
  /** 同一個字根的幾種寫法，例如 cide、cid。 */
  forms: string[];
  zh: string;
  links: Link[];
}
export interface Chain {
  roots: Root[];
  /** 詞形變化，例如 fluctuate → fluctuation。 */
  family: string[];
  /** 不規則變化，例如 write、wrote、written；原形在最前面。 */
  tenses: string[];
}

/** engra 沒收錄的家族。 */
const MORE_FAMILIES = `
deteriorate deterioration
mitigate mitigation
literacy literate illiterate illiteracy
obsolete obsolescent obsolescence
volunteer voluntary voluntarily
ubiquitous ubiquity
margin marginal marginalise marginalised marginalisation
obese obesity
urban urbanise urbanisation
infrastructure structure structural
pedagogy pedagogical
`;

const prefixes = new Map(PREFIXES.trim().split(/[|\n]/).map((entry) => entry.split(' ') as [string, string]));

function parseLink(entry: string, forms: string[], meaning: string): Link {
  const [spelling = '', gloss = ''] = entry.split(' ');
  const [zh = '', hint = ''] = gloss.split(':');
  const pieces = spelling.split('-').map((piece) => /^(\w+)(?:\((.+)\))?$/.exec(piece) ?? [piece, piece]);
  const at = pieces.findIndex(([, text]) => forms.includes(text!));
  const parts = pieces.map(([, text = '', own], index) => ({
    text,
    zh: index === at ? meaning : (own ?? (index < at ? (prefixes.get(text) ?? '') : '')),
    root: index === at,
  }));
  return { word: parts.map((part) => part.text).join(''), zh, hint, parts };
}

export const ALL_ROOTS: Root[] = ROOTS.trim().split('\n').map((line) => {
  const [spellings = '', zh = '', words = ''] = line.split('|');
  const forms = spellings.split(' ');
  return { forms, zh, links: words.split(';').map((entry) => parseLink(entry, forms, zh)) };
});

const rootsByWord = Map.groupBy(ALL_ROOTS.flatMap((root) => root.links.map((link) => ({ root, link }))), ({ link }) => link.word);

const familyByWord = new Map<string, Set<string>>();
for (const line of [...FAMILIES.trim().split('\n'), ...MORE_FAMILIES.trim().split('\n')]) {
  const words = line.split(' ');
  for (const word of words) familyByWord.set(word, new Set([...(familyByWord.get(word) ?? []), ...words]));
}

/** 字根表裡的這個字；要一模一樣。 */
export const linkOf = (word: string): Link | undefined => rootsByWord.get(word.toLowerCase())?.[0]?.link;

/** 別的字裡找得到字根就標出來。 */
function split(word: string, form: string): Part[] {
  const at = word.toLowerCase().indexOf(form.toLowerCase());
  if (at < 0) return [{ text: word, zh: '', root: false }];
  return [
    { text: word.slice(0, at), zh: '', root: false },
    { text: word.slice(at, at + form.length), zh: '', root: true },
    { text: word.slice(at + form.length), zh: '', root: false },
  ].filter((part) => part.text);
}

function rootFrom(card: Card, own: OwnRoot): Root {
  const parts = own.parts.length > 0 ? own.parts.map((part) => ({ ...part, root: part.text.toLowerCase() === own.form.toLowerCase() })) : split(card.word, own.form);
  return { forms: [own.form], zh: own.zh, links: [{ word: card.word, zh: card.zh, hint: own.hint, parts }, ...own.links.map(({ word, zh }) => ({ word, zh, hint: '', parts: split(word, own.form) }))] };
}

/** 字根表沒有的字，用 Gemini 存在卡片上的；點到同字根的字也找得到。 */
export function ownRootOf(word: string, cards: readonly Card[]): { root: Root; link: Link } | undefined {
  const key = word.toLowerCase();
  const card = cards.find((one) => one.root && one.word.toLowerCase() === key) ?? cards.find((one) => one.root?.links.some((link) => link.word.toLowerCase() === key));
  if (!card?.root) return undefined;
  const root = rootFrom(card, card.root);
  return { root, link: root.links.find((link) => link.word.toLowerCase() === key)! };
}

export function chainOf(input: string): Chain {
  const word = input.toLowerCase();
  const tenses = formsOf(word);
  // suspected 這種變化查不到時，改查原形
  const known = [word, ...tenses.slice(0, 1), ...bases(word)].find((form) => rootsByWord.has(form) || familyByWord.has(form)) ?? word;
  const family = [...(familyByWord.get(known) ?? [])];
  const relative = rootsByWord.has(known) ? known : family.find((member) => rootsByWord.has(member));
  return {
    roots: rootsByWord.get(relative ?? '')?.map(({ root }) => root) ?? [],
    family: family.filter((member) => member !== word),
    tenses,
  };
}

export const hasChain = (word: string) => {
  const { roots, family, tenses } = chainOf(word);
  return roots.length + family.length + tenses.length > 0;
};
