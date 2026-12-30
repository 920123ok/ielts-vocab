import type { Db } from '../db/db';
import { dropImport, retryImport, useImports, type ImportJob, type ImportKind } from '../read/import-jobs';
import { importProblem } from './import-problem';

const doing = ({ total, pages }: ImportJob) => (total > 1 ? `認字中，第 ${Math.min(total, Object.keys(pages).length + 1)} 頁，共 ${total} 頁` : '讀取中');

/** 正在匯入、等人看、或失敗的檔案。換到別的畫面也會繼續做。 */
export function ImportList({ db, kinds, open, onOpen }: { db: Db; kinds: readonly ImportKind[]; open: string; onOpen: (job: ImportJob) => void }) {
  const jobs = useImports().filter(({ kind, text }) => kinds.includes(kind) && (kind !== 'draft' || text.trim()));
  if (jobs.length === 0) return null;
  return (
    <ul class="entries imports" aria-label="匯入">
      {jobs.map((job) => (
        <li key={job.id} class="entry">
          {job.status === 'ready' ? (
            <button type="button" class="row" onClick={() => onOpen(job)}>
              <span class="word">{job.name || '沒貼完的文章'}</span>
              <span class="tags">{open}</span>
            </button>
          ) : (
            <div class="row">
              <span class="word">{job.name}</span>
              {job.status === 'working' ? <span class="gloss" role="status">{doing(job)}</span> : <span class="problem" role="alert">{importProblem(job.failure)}</span>}
            </div>
          )}
          {job.status === 'failed' && (job.failure === 'offline' || job.failure === 'storage' || job.failure === 'stuck') && <button type="button" class="quiet" onClick={() => void retryImport(db, job)}>重試</button>}
          <button type="button" class="quiet remove" aria-label={`移除 ${job.name || '沒貼完的文章'}`} onClick={() => void dropImport(db, job.id)}>{job.status === 'working' ? '取消' : '移除'}</button>
        </li>
      ))}
    </ul>
  );
}
