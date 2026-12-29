import { useEffect, useState } from 'preact/hooks';

/** 和 styles.css 的電腦版用同一個寬度。 */
const WIDE = '(min-width: 60rem)';

/** 是不是電腦那麼寬的畫面；拉大縮小視窗會跟著變。 */
export function useWide(): boolean {
  const [wide, setWide] = useState(() => matchMedia(WIDE).matches);
  useEffect(() => {
    const query = matchMedia(WIDE);
    const update = () => setWide(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return wide;
}
