export interface Piece {
  text: string;
  blank: boolean;
}

/** 照順序把句子切成一般文字和要挖空的部分；找不到的就不挖。 */
export function cloze(sentence: string, blanks: readonly string[]): Piece[] {
  const pieces: Piece[] = [];
  const letter = /[\p{L}\p{N}]/u;
  let from = 0;
  for (const blank of blanks) {
    if (!blank) continue;
    let at = sentence.indexOf(blank, from);
    // 整個字才算，to 不會挖到 tomorrow
    while (at >= 0 && (letter.test(sentence[at - 1] ?? '') || letter.test(sentence[at + blank.length] ?? ''))) at = sentence.indexOf(blank, at + 1);
    if (at < 0) continue;
    if (at > from) pieces.push({ text: sentence.slice(from, at), blank: false });
    pieces.push({ text: blank, blank: true });
    from = at + blank.length;
  }
  if (from < sentence.length) pieces.push({ text: sentence.slice(from), blank: false });
  return pieces;
}
