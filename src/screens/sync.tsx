import { useEffect } from 'preact/hooks';
import { useLibrary } from '../db/library';
import { canSync, login, syncNow, turnOff, useSync, watch } from '../sync/sync';
import { Switch } from './switch';

const PROBLEMS = {
  login: 'Google 登入過期了。',
  refused: '沒有登入成功，請再試一次。',
  api: 'Google 雲端硬碟的權限還沒打開。',
  newer: '另一台的 app 比較新。請先更新這台。',
  failed: '沒有同步成功，請再試一次。',
} as const;

/** 資料讀好後開始同步，沒有畫面。 */
export function SyncWatch() {
  const ready = useLibrary().status === 'ready';
  const { on } = useSync();
  useEffect(() => (ready && on ? watch() : undefined), [ready, on]);
  return null;
}

/** 登入過期時，在今日頁提醒。 */
export function SyncNudge() {
  const { on, problem } = useSync();
  return on && problem === 'login' ? <button type="button" class="quiet" onClick={login}>登入 Google 繼續同步</button> : null;
}

export function SyncSettings() {
  const { on, busy, at, problem } = useSync();
  if (!canSync()) return null;
  return (
    <section aria-label="同步">
      <h2>同步</h2>
      <Switch on={on} onFlip={(next) => (next ? login() : turnOff())}>手機和電腦同步</Switch>
      {on && (
        <div class="import">
          {problem === 'login' || problem === 'refused'
            ? <button type="button" onClick={login}>登入 Google</button>
            : <button type="button" disabled={busy} onClick={() => void syncNow(true)}>{busy ? '同步中' : '立即同步'}</button>}
        </div>
      )}
      {problem ? <p class="problem" role="alert">{PROBLEMS[problem]}</p> : on && at > 0 && <p class="gloss" role="status">上次同步：{new Date(at).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>}
      <p class="gloss">單字進度、考題和聽力成績、學習時間，存在你的 Google 雲端硬碟。</p>
    </section>
  );
}
