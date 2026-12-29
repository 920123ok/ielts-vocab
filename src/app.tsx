import { useEffect, useState } from 'preact/hooks';
import { useRegisterSW } from 'virtual:pwa-register/preact';
import { TABS, tabFromHash, type TabId } from './lib/tabs';
import { CardViewer } from './screens/card-viewer';
import { Cards } from './screens/cards';
import { Coming } from './screens/coming';
import { QuickSearch } from './screens/quick-search';
import { Settings } from './screens/settings';
import { Today } from './screens/today';

const ICONS: Record<TabId, string> = {
  today: 'M5 4h14v16H5zM9 4v16M12 9h4M12 13h4',
  practice: 'M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3',
  cards: 'M4 8h12v12H4zM8 8V4h12v12h-4',
  stats: 'M5 20v-7M12 20V5M19 20v-10',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
};

function useTab(): TabId {
  const [tab, setTab] = useState(() => tabFromHash(location.hash));
  useEffect(() => {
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
    case 'cards':
      return <Cards />;
    case 'settings':
      return <Settings />;
    default:
      return <Coming tab={tab} />;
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
      <QuickSearch />
      <CardViewer />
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
