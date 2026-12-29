import { applyLook, MODES, nextMode, type Look } from '../lib/look';
import { setPrefs, usePrefs } from '../lib/prefs';

/** 自動是半亮半暗的圓，亮是太陽，暗是月亮。 */
const ICONS: Record<Look['mode'], string> = {
  system: 'M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16M12 4v16M12 8l5-2M12 12h8M12 16l5 2',
  light: 'M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5',
  dark: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
};

/** 開關燈：自動、亮、暗。 */
export function Lamp() {
  const { look } = usePrefs();
  const { label } = MODES.find(({ id }) => id === look.mode)!;
  const press = () => {
    const next = { ...look, mode: nextMode(look.mode, matchMedia('(prefers-color-scheme: dark)').matches) };
    setPrefs({ look: next });
    applyLook(next);
  };
  return (
    <button type="button" class="lamp" aria-label={`明暗：${label}`} title="開燈、關燈、自動" onClick={press}>
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[look.mode]} /></svg>
      {label}
    </button>
  );
}
