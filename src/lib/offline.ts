import { useEffect, useState } from 'preact/hooks';

/** Service worker 啟用後，app 的檔案已全部存進裝置。 */
export function useOfflineReady(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    navigator.serviceWorker?.ready.then(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);
  return ready;
}
