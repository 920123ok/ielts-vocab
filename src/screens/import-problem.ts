import { ImportError, type ImportFailure } from '../read/epub';

const PROBLEM: Record<ImportFailure | 'stuck' | 'storage', string> = {
  invalid: '檔案打不開，可能壞了。',
  kind: '還不支援這種檔案。舊版 Word（.doc）先另存成 .docx。',
  locked: '這本書有防拷，只能用原本的閱讀軟體打開。',
  password: '這份 PDF 有密碼，先解開再匯入。',
  photo: '這種照片格式打不開，先存成 JPG。',
  empty: '裡面找不到英文字。',
  stuck: '試了三次都沒做完，檔案可能太大。',
  storage: '沒有存下來，裝置的儲存空間可能不夠。',
  offline: '第一次讀這種檔案要連網路。',
};
export function importProblem(error: unknown): string {
  if (error instanceof ImportError) return PROBLEM[error.reason];
  if (typeof error === 'string' && error in PROBLEM) return PROBLEM[error as keyof typeof PROBLEM];
  console.error(error);
  return PROBLEM.storage;
}
