/** 開源的英英字典：Open English WordNet 2025，CC BY 4.0。由 scripts/dictionary.mjs 切成小檔。 */
type RawSense = [definition: string, examples: string[], synonyms: string[]];
type RawEntry = [ipa: string, parts: [pos: string, senses: RawSense[]][]];
type Shard = Record<string, RawEntry>;

export interface Sense {
  definition: string;
  examples: string[];
  synonyms: string[];
}
export interface Entry {
  word: string;
  ipa: string;
  parts: { pos: string; senses: Sense[] }[];
}

/** 同一個檔放開頭兩個字母相同的字；字很多的開頭切成三個字母。 */
const BUSY = new Set(['co', 're', 'in', 'st', 'un', 'pr', 'de', 'di', 'ca', 'ma', 'pa', 'ba', 'tr', 'su', 'ha', 'se', 'sp', 'mi', 'ch', 'ex']);
export function shardOf(word: string): string {
  const letters = word.replace(/[^a-z]/g, '');
  return BUSY.has(letters.slice(0, 2)) ? letters.slice(0, 3) : letters.slice(0, 2);
}

const POS: Record<string, string> = { n: 'n.', v: 'v.', a: 'adj.', s: 'adj.', r: 'adv.' };

const shards = new Map<string, Promise<Shard>>();
function load(name: string): Promise<Shard> {
  let shard = shards.get(name);
  if (!shard) {
    shard = fetch(`${import.meta.env.BASE_URL}dictionary/${name}.json`).then((response) => {
      if (response.status === 404) return {};
      if (!response.ok) throw new Error(`讀不到字典 ${name}：${response.status}`);
      return response.json() as Promise<Shard>;
    });
    // 斷線時別把失敗記住
    shard.catch(() => shards.delete(name));
    shards.set(name, shard);
  }
  return shard;
}

/** 查一個字；變化過的字會找原形，例如 mitigates 查到 mitigate。查不到是 null。 */
export async function lookUp(input: string, getShard: (name: string) => Promise<Shard> = load): Promise<Entry | null> {
  const { bases } = await import('../library/words');
  const typed = input.trim().toLowerCase().replaceAll('’', "'");
  if (!/^[a-z]/.test(typed)) return null;
  for (const word of new Set([typed, ...bases(typed)])) {
    const shard = await getShard(shardOf(word));
    if (!Object.hasOwn(shard, word)) continue;
    const [ipa, parts] = shard[word]!;
    return {
      word,
      ipa: ipa && `/${ipa}/`,
      parts: parts.map(([pos, senses]) => ({ pos: POS[pos] ?? pos, senses: senses.map(([definition, examples, synonyms]) => ({ definition, examples, synonyms })) })),
    };
  }
  return null;
}
