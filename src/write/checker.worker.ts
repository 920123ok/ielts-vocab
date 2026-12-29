import { Dialect, LocalLinter } from 'harper.js';
import { binary } from 'harper.js/binary';
import type { Issue } from './issues';

const KINDS: Record<string, string> = {
  Spelling: '拼字', Typo: '拼字', Grammar: '文法', Agreement: '單複數', WordChoice: '用字', Usage: '用法', Punctuation: '標點', Repetition: '重複', Redundancy: '重複',
  Capitalization: '大小寫', Style: '文風', Enhancement: '文風', Formatting: '格式', Readability: '長度',
};
/** 只數空格的差別太瑣碎，句子長短留給 Gemini 評。 */
const SKIP = new Set(['Readability', 'Formatting']);
const REMOVE = 1;
const INSERT_AFTER = 2;

const linter = new LocalLinter({ binary, dialect: Dialect.British });

async function check(text: string): Promise<Issue[]> {
  const lints = await linter.lint(text, { language: 'plaintext' });
  // Harper 用字元算位置，emoji 在 JavaScript 裡佔兩格
  const offsets = [0];
  for (const char of text) offsets.push(offsets.at(-1)! + char.length);
  return lints.filter((lint) => !SKIP.has(lint.lint_kind())).map((lint) => {
    const span = lint.span();
    const [start, end] = [offsets[span.start]!, offsets[span.end]!];
    const own = text.slice(start, end);
    const fixes = lint.suggestions().map((suggestion) => {
      const kind = suggestion.kind() as number;
      return kind === REMOVE ? '' : kind === INSERT_AFTER ? own + suggestion.get_replacement_text() : suggestion.get_replacement_text();
    });
    return { start, end, text: own, kind: KINDS[lint.lint_kind()] ?? '其他', message: lint.message(), english: true, fixes: fixes.slice(0, 3) };
  });
}

self.onmessage = async ({ data: text }: MessageEvent<string>) => {
  try {
    self.postMessage({ text, issues: await check(text) });
  } catch (error) {
    self.postMessage({ text, error: String(error) });
  }
};
