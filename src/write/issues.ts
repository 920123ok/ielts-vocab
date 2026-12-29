/** 一個可以改的地方。start 和 end 是 JavaScript 字串的位置。 */
export interface Issue {
  start: number;
  end: number;
  /** 原文，改字之後用來確認位置還對。 */
  text: string;
  kind: string;
  message: string;
  /** message 是英文（Harper 的說明）。 */
  english?: boolean;
  /** 建議換成什麼，空字串是刪掉。 */
  fixes: string[];
}

interface Rule {
  pattern: RegExp;
  kind: string;
  message: string;
  fix: (match: RegExpExecArray) => string;
}

const SUBJECT: Record<string, string> = { me: 'I', him: 'he', her: 'she', us: 'we', them: 'they', you: 'you' };
const PLURAL: Record<string, string> = { thinks: 'think', believes: 'believe', has: 'have', is: 'are', was: 'were', needs: 'need', wants: 'want', does: 'do', likes: 'like', prefers: 'prefer' };
const SINGULAR: Record<string, string> = { have: 'has', are: 'is', were: 'was' };
const START = String.raw`(?<=^|[.!?,;]\s+|\b(?:because|but|although|though|while|and)\s+)`;

/** 中文母語者常犯、Harper 又抓不到的。寧可漏掉，也不要把對的說成錯。 */
const RULES: Rule[] = [
  { pattern: /\bin the one hand\b/gi, kind: '介系詞', message: '固定用法是 on the one hand，後面常接 on the other hand。', fix: () => 'on the one hand' },
  { pattern: /\bthere (is|was)(?= (?:many|several|various|numerous|some \w+s|two|three|four|five)\b)/gi, kind: '單複數', message: '後面是複數，用 there are。', fix: ([, verb]) => `there ${verb!.toLowerCase() === 'is' ? 'are' : 'were'}` },
  { pattern: /\b(suggest(?:s|ed)?) (me|him|her|us|them|you) to\b/gi, kind: '句型', message: 'suggest 不接「人 + to」，改成 suggest that 加主詞和原形動詞。', fix: ([, verb, person]) => `${verb} that ${SUBJECT[person!.toLowerCase()]}` },
  { pattern: /(?<=\b(?:many|some|most|few|young|old|other|these|those) )peoples\b/gi, kind: '單複數', message: 'people 已經是複數，不加 s。', fix: () => 'people' },
  { pattern: new RegExp(`(?<=(?:^|[.!?,;]\\s+|\\b(?:that|because)\\s+)(?:many|some|most|few|young|old|other) (?:people|children) )(${Object.keys(PLURAL).join('|')})\\b`, 'gi'), kind: '單複數', message: 'people 和 children 是複數，動詞不加 s。', fix: ([, verb]) => PLURAL[verb!.toLowerCase()]! },
  { pattern: /(?<=(?:^|[.!?,;]\s+|\b(?:that|because)\s+)(?:many|some|most|few) (?!news )\w+[^s\W]s )(thinks|believes|has|needs|wants|likes|prefers)\b/gi, kind: '單複數', message: '主詞是複數，動詞不加 s。', fix: ([, verb]) => PLURAL[verb!.toLowerCase()]! },
  { pattern: /(?<=\bthe number of (?:(?!who|that|which|and)\w+ ){0,2}(?:\w+s|people|children) )(have|are|were)\b/gi, kind: '單複數', message: 'the number of 的主詞是 number，用單數動詞。', fix: ([, verb]) => SINGULAR[verb!.toLowerCase()]! },
  { pattern: /(?<=\b(?:do|does|did)(?: not|n['’]t) )(?:has|had)\b/gi, kind: '動詞', message: 'do、does、did 後面用原形動詞。', fix: () => 'have' },
  { pattern: /(?<=(?:^|[.!?]\s+)(?:although|though|even though)\b[^.!?,]+, )but /gi, kind: '句型', message: 'although 和 but 只用一個。', fix: () => '' },
  { pattern: /(?<=(?:^|[.!?]\s+)because\b[^.!?,]+, )so /gi, kind: '句型', message: 'because 和 so 只用一個。', fix: () => '' },
  { pattern: /\bmore (better|worse|easier|cheaper|bigger|faster|higher|lower|larger|stronger|healthier|safer)\b/gi, kind: '比較級', message: '這個字已經是比較級，前面不加 more。', fix: ([, word]) => word! },
  { pattern: /\bin my opinion, I (?:think|believe) (?:that )?/gi, kind: '重複', message: 'in my opinion 和 I think 意思一樣，留一個就好。', fix: () => 'in my opinion, ' },
  { pattern: /\b(ca|wo|do|does|did|is|are|was|were|has|have|had|should|would|could)n['’]t\b/gi, kind: '正式', message: '雅思寫作是正式文體，縮寫要拆開。', fix: ([, verb]) => ({ ca: 'cannot', wo: 'will not' })[verb!.toLowerCase()] ?? `${verb} not` },
  { pattern: new RegExp(`${START}((?:he|she|it) )(reduce|improve|make|help|cause|increase|provide|give|need|want|lead|create|allow|bring|take|affect|have)\\b`, 'gi'), kind: '單複數', message: '主詞是 he、she、it，現在式動詞要加 s。', fix: ([, subject, verb]) => subject! + (verb!.toLowerCase() === 'have' ? 'has' : `${verb}s`) },
];

const sameCase = (from: string, to: string) => (/^\p{Lu}/u.test(from) ? to.charAt(0).toUpperCase() + to.slice(1) : to);

export function ownIssues(text: string): Issue[] {
  const found = RULES.flatMap(({ pattern, kind, message, fix }) =>
    [...text.matchAll(pattern)].map((match) => ({
      start: match.index, end: match.index + match[0].length, text: match[0], kind, message, fixes: [sameCase(match[0], fix(match as RegExpExecArray))],
    })),
  );
  return merge(found, []);
}

/** 依位置排好；重疊的留前面那組。 */
export function merge(first: readonly Issue[], second: readonly Issue[]): Issue[] {
  const kept: Issue[] = [];
  for (const issue of [...first, ...second]) if (!kept.some((own) => issue.start < own.end && own.start < issue.end)) kept.push(issue);
  return kept.sort((a, b) => a.start - b.start);
}

export const stillThere = (text: string, issue: Issue) => text.slice(issue.start, issue.end) === issue.text;

export interface Segment {
  text: string;
  issue?: Issue;
}
export function segments(text: string, issues: readonly Issue[]): Segment[] {
  const parts: Segment[] = [];
  let at = 0;
  for (const issue of issues) {
    if (!stillThere(text, issue)) continue;
    if (issue.start > at) parts.push({ text: text.slice(at, issue.start) });
    parts.push({ text: issue.text, issue });
    at = issue.end;
  }
  if (at < text.length || parts.length === 0) parts.push({ text: text.slice(at) });
  return parts;
}

export const applyFix = (text: string, { start, end }: Issue, fix: string) => text.slice(0, start) + fix + text.slice(end);
export const countWords = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;
