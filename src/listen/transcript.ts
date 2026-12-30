import type { Book } from '../read/epub';

export interface Line {
  /** 第幾秒開始。 */
  at: number;
  /** 第幾秒結束；最後一句不知道就是 null。 */
  end: number | null;
  text: string;
}

const ID = /^[\w-]{11}$/;
export function videoId(input: string): string | null {
  const text = input.trim();
  if (ID.test(text)) return text;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  const id = host === 'youtu.be' ? url.pathname.slice(1)
    : host === 'youtube.com' || host === 'youtube-nocookie.com' ? url.searchParams.get('v') ?? /^\/(?:shorts|live|embed)\/([^/]+)/.exec(url.pathname)?.[1] ?? ''
    : '';
  return ID.test(id) ? id : null;
}

const CLOCK = String.raw`(?:\d{1,2}:)?\d{1,3}:\d{2}(?:[.,]\d{1,3})?`;
const RANGE = new RegExp(`^(${CLOCK})\\s*-->\\s*(${CLOCK})`);
/** 0:05、(0:05)，或歌詞檔 LRC 的 [00:05.20]。 */
const STAMP = new RegExp(`^(?:[([](${CLOCK})[)\\]]\\s*|(${CLOCK})(?:\\s+|$))(.*)$`);
/** ASS 字幕檔的一句。 */
const DIALOGUE = new RegExp(`^Dialogue:[^,]*,(${CLOCK}),(${CLOCK}),(?:[^,]*,){6}(.*)$`);
/** YouTube 給螢幕報讀用的時間，例如 1 minute, 5 seconds。 */
const SPOKEN = /^(?:\d+\s*(?:hours?|minutes?|seconds?|小時|分鐘|分|秒鐘|秒)[\s,，]*)+$/i;
const NOISE = /<[^>]+>|\{\\[^}]*\}|\\N|\[[^\]]*\]|>>/g;
export const seconds = (clock: string) => clock.replace(',', '.').split(':').reduce((total, part) => total * 60 + Number(part), 0);

const MAX_WORDS = 28;
const LONG = 20;
const PAUSE = 3;
/** 一段字幕最多唸幾秒；後面接著長空白時，重播才停得下來。 */
const MAX_CUE = 12;

function readCues(input: string): Line[] {
  const cues: Line[] = [];
  let open: Line | null = null;
  const lines = input.replace(/\r\n?/g, '\n').split('\n').map((line) => line.trim());
  for (const [index, line] of lines.entries()) {
    const said = DIALOGUE.exec(line);
    if (said) {
      cues.push({ at: seconds(said[1]!), end: seconds(said[2]!), text: said[3]! });
      continue;
    }
    const range = RANGE.exec(line);
    const stamp = range ? null : STAMP.exec(line);
    if (range || stamp) {
      const at = seconds((range ? range[1] : stamp![1] ?? stamp![2])!);
      if (open && open.end === null) open.end = Math.min(at, open.at + MAX_CUE);
      open = { at, end: range ? seconds(range[2]!) : null, text: stamp?.[3] ?? '' };
      cues.push(open);
    } else if (open && line && !SPOKEN.test(line) && !(/^\d+$/.test(line) && RANGE.test(lines[index + 1] ?? ''))) open.text += ` ${line}`;
  }
  return cues.map((cue) => ({ ...cue, text: cue.text.replace(NOISE, ' ').replace(/\s+/g, ' ').trim() })).filter(({ text }) => text);
}

/** 字幕常把一句拆成好幾段，併回完整的句子；沒有標點的自動字幕照長度和停頓斷開。 */
export const parseTranscript = (input: string): Line[] => joinCues(readCues(input));
export function joinCues(cues: readonly Line[]): Line[] {
  const lines: Line[] = [];
  for (const cue of cues) {
    const last = lines.at(-1);
    const size = last ? last.text.split(' ').length : 0;
    const joins = last && !/[.!?…]["”’)]*$/.test(last.text) && size < LONG && size + cue.text.split(' ').length <= MAX_WORDS && cue.at - (last.end ?? cue.at) < PAUSE;
    if (joins) {
      last.text += ` ${cue.text}`;
      last.end = cue.end;
    } else lines.push({ ...cue });
  }
  return lines;
}

export const lineAt = (lines: readonly Line[], time: number) => lines.findLastIndex(({ at }) => at <= time + 0.05);

const plain = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** 和原句逐字比，漏掉或聽錯的標出來。用最長共同子序列，漏一個字不會害後面全錯。 */
export function compare(heard: string, line: string): { text: string; right: boolean }[] {
  const own = heard.split(/\s+/).map(plain).filter(Boolean);
  const words = line.split(/\s+/).filter(Boolean);
  const good = words.map(plain);
  const best = Array.from({ length: own.length + 1 }, () => new Array<number>(good.length + 1).fill(0));
  for (let i = own.length - 1; i >= 0; i--) for (let j = good.length - 1; j >= 0; j--) best[i]![j] = own[i] === good[j] ? best[i + 1]![j + 1]! + 1 : Math.max(best[i + 1]![j]!, best[i]![j + 1]!);
  const right = new Set<number>();
  for (let i = 0, j = 0; i < own.length && j < good.length; ) {
    if (own[i] === good[j]) {
      right.add(j);
      i++;
      j++;
    } else if (best[i + 1]![j]! >= best[i]![j + 1]!) i++;
    else j++;
  }
  // 只有標點的不用寫
  return words.map((text, index) => ({ text, right: right.has(index) || !good[index] }));
}

const PER_PARAGRAPH = 5;
export function toArticle(title: string, lines: readonly Line[]): Book {
  const blocks = [];
  for (let at = 0; at < lines.length; at += PER_PARAGRAPH) blocks.push({ kind: 'text' as const, text: lines.slice(at, at + PER_PARAGRAPH).map(({ text }) => text).join(' ') });
  return { title, author: '聽力字幕', chapters: [{ title, blocks }] };
}
