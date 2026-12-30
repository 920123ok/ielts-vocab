import 'fake-indexeddb/auto';
import { expect, it, vi } from 'vitest';
import { openDb } from '../src/db/db';
import { dropImport, editImport, emptyDraft, importJobs } from '../src/read/import-jobs';

it('按移除，等真的刪掉了畫面才消失，馬上重開也不會再冒出來', async () => {
  const db = await openDb();
  const draft = emptyDraft();
  await editImport(db, draft, 'My museum');
  const dropped = dropImport(db, draft.id);
  expect(importJobs()).toHaveLength(1);
  await vi.waitFor(() => expect(importJobs()).toHaveLength(0));
  expect(await db.get('imports', draft.id)).toBeUndefined();
  await dropped;
  // 同一個代號之後還能再用
  await editImport(db, draft, 'Again');
  expect(importJobs()).toHaveLength(1);
});
