import { parseKey, QUESTIONS, type Section } from './answers';

/** 官方公開的完整考題。這裡只有網址，按了才從官方網站下載到使用者的裝置。 */
export interface Official {
  title: string;
  section: Section;
  pdf: string;
  /** 解答的 PDF。 */
  key: string;
  /** 一打開並排的兩頁：文章和題目。 */
  open: [text: number, ask: number];
}

export const OFFICIAL: readonly Official[] = [
  {
    title: 'IDP 學術閱讀 A', section: 'reading', open: [2, 4],
    pdf: 'https://assets.ctfassets.net/unrdeg6se4ke/66u1u4P2VHvJlVAtqiMH6k/32cebfc393c3d9473692f045c27585a6/IELTS_Academic_Practice_Reading_test__1__-_Questions.pdf',
    key: 'https://assets.ctfassets.net/unrdeg6se4ke/53TjA2Re8t75scac3y6dUg/bd5817cb641f5ba1ec776f192ad18571/IELTS_Academic_Practice_Reading_test__1__-_Answers.pdf',
  },
  {
    title: 'IDP 學術閱讀 B', section: 'reading', open: [2, 4],
    pdf: 'https://assets.ctfassets.net/unrdeg6se4ke/4MmcNNrInc2gJDrg4IRujq/dc83e15670a8decad10a03c06fb1f27f/IELTS_Academic_Practice_Reading_test__2__-_Questions.pdf',
    key: 'https://assets.ctfassets.net/unrdeg6se4ke/79OtUZK4b4Rybz7FcKGZIK/ff4be1efba7d07636f24bcee77ab537b/IELTS_Academic_Practice_Reading_test__2__-_Answers.pdf',
  },
];

/** 下載題目和解答。解答讀不出來時照樣能作答，交卷後自己填。 */
export async function download({ title, pdf, key }: Official): Promise<{ file: File; key: string[] }> {
  const get = async (url: string) => {
    const answer = await fetch(url);
    if (!answer.ok) throw new Error(`${answer.status} ${url}`);
    return answer.blob();
  };
  const [paper, answers, { openPdf, readWords }] = await Promise.all([get(pdf), get(key), import('./pdf')]);
  const doc = await openPdf(answers);
  const found = new Map<number, string>();
  try {
    for (let page = 1; page <= doc.numPages; page++) for (const [question, text] of parseKey(await readWords(doc, page))) if (!found.has(question)) found.set(question, text);
  } finally {
    void doc.loadingTask.destroy();
  }
  return { file: new File([paper], `${title}.pdf`, { type: 'application/pdf' }), key: Array.from({ length: QUESTIONS }, (_, at) => found.get(at + 1) ?? '') };
}
