import { useLayoutEffect, useState } from 'preact/hooks';
import { useRegisterSW } from 'virtual:pwa-register/preact';
import { TABS, tabFromHash, type TabId } from './lib/tabs';
import { CardViewer } from './screens/card-viewer';
import { ChainViewer } from './screens/chain-lazy';
import { Cards } from './screens/cards';
import { Lamp } from './screens/lamp';
import { QuickSearch } from './screens/quick-search';
import { Read } from './screens/read';
import { Settings } from './screens/settings';
import { Stats } from './screens/stats';
import { SyncWatch } from './screens/sync';
import { Today } from './screens/today';

const ICONS: Record<TabId, string> = {
  today: 'M5 4h14v16H5zM9 4v16M12 9h4M12 13h4',
  read: 'M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14',
  cards: 'M4 8h12v12H4zM8 8V4h12v12h-4',
  stats: 'M5 20v-7M12 20V5M19 20v-10',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
};

function useTab(): TabId {
  const [tab, setTab] = useState(() => tabFromHash(location.hash));
  // 畫完馬上開始聽，剛打開就換頁才不會漏掉
  useLayoutEffect(() => {
    const update = () => {
      setTab(tabFromHash(location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return tab;
}

function Screen({ tab }: { tab: TabId }) {
  switch (tab) {
    case 'today':
      return <Today />;
    case 'read':
      return <Read />;
    case 'cards':
      return <Cards />;
    case 'stats':
      return <Stats />;
    case 'settings':
      return <Settings />;
  }
}

export function App() {
  const tab = useTab();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  return (
    <div class="shell">
      <main key={tab}><Screen tab={tab} /></main>
      <SyncWatch />
      <Lamp />
      <QuickSearch />
      <CardViewer />
      <ChainViewer />
      {needRefresh && (
        <div class="toast" role="status">
          <span>有新版本</span>
          <button class="quiet" onClick={() => setNeedRefresh(false)}>稍後</button>
          <button onClick={() => updateServiceWorker()}>更新</button>
        </div>
      )}
      <nav aria-label="主選單">
        {TABS.map(({ id, label }) => (
          <a key={id} href={`#/${id}`} aria-current={tab === id ? 'page' : undefined}>
            <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[id]} /></svg>
            {label}
          </a>
        ))}
      </nav>
    </div>
  );
}
