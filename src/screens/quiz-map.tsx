import type { ComponentChildren } from 'preact';

type Spot = readonly [text: string, x: number, y: number];
/** 地圖題的底圖。字母是選項，其他字是地標。 */
const MAPS: Record<string, { name: string; art: ComponentChildren; marks: readonly Spot[]; spots: readonly Spot[] }> = {
  park: {
    name: 'Elmwood Country Park',
    art: (
      <>
        <path class="edge" d="M200 320V143M44 214H356" />
        <path class="way" d="M200 320V143M45 214H355" />
        <path class="dash" d="M200 320V143M45 214H355" />
        <path class="thing" d="M134 254h48v36h-48zM218 228h48v36h-48zM4 194h40v40h-40zM140 162h48v36h-48zM356 194h40v40h-40zM176 8h48v34h-48zM292 92h48v36h-48z" />
        <ellipse class="water" cx="200" cy="96" rx="82" ry="48" />
      </>
    ),
    marks: [['Lake', 200, 96], ['Main entrance', 262, 308]],
    spots: [['A', 158, 272], ['B', 242, 246], ['C', 24, 214], ['D', 164, 180], ['E', 376, 214], ['F', 200, 25], ['G', 316, 110]],
  },
  library: {
    name: 'Library, ground floor',
    art: (
      <>
        <path class="wall" d="M180 290H20V20H380V290H220" />
        <path class="thing" d="M24 240h48v44h-48zM24 130h48v50h-48zM24 26h48v44h-48zM150 26h100v44h-100zM328 140h48v50h-48zM328 240h48v44h-48z" />
        <rect class="thing" x="140" y="150" width="120" height="40" rx="6" />
        <path class="wall" d="M310 20V80H380" />
      </>
    ),
    marks: [['Information desk', 200, 170], ['Stairs', 345, 50], ['Door', 200, 304]],
    spots: [['A', 48, 262], ['B', 48, 155], ['C', 48, 48], ['D', 200, 48], ['E', 352, 165], ['F', 352, 262]],
  },
};

export function QuizMap({ name }: { name: string }) {
  const { name: title, art, marks, spots } = MAPS[name]!;
  return (
    <svg class="quiz-map" viewBox="0 0 400 320" role="img" aria-label={title}>
      {art}
      {marks.map(([text, x, y]) => <text key={text} x={x} y={y}>{text}</text>)}
      {spots.map(([letter, x, y]) => <g key={letter}><circle cx={x} cy={y} r="12" /><text class="spot" x={x} y={y}>{letter}</text></g>)}
    </svg>
  );
}
/** 測試用：地圖上有哪些字母。 */
export const lettersOn = (name: string) => MAPS[name]?.spots.map(([letter]) => letter);
