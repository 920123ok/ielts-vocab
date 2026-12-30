const PATHS = {
  play: 'M8 5.5v13l11-6.5z',
  pause: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z',
  again: 'M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z',
  previous: 'M6 5h2.5v14H6zM19 5.5v13L9.5 12z',
  next: 'M15.5 5H18v14h-2.5zM5 5.5v13l9.5-6.5z',
  loop: 'M7 7h9v3l4.5-4L16 2v3H5v7h2zm10 10H8v-3l-4.5 4L8 22v-3h11v-7h-2z',
  eye: 'M12 5C6.5 5 2.7 9.2 1.5 12c1.2 2.8 5 7 10.5 7s9.300-4.200 10.500-7C21.300 9.200 17.500 5 12 5zm0 11.500a4.500 4.500 0 1 1 0-9 4.500 4.500 0 0 1 0 9zm0-2a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  list: 'M4 6h16v2H4zM4 11h16v2H4zM4 16h11v2H4z',
  mic: 'M12 2.500a3.500 3.500 0 0 0-3.500 3.500v5.500a3.500 3.500 0 0 0 7 0V6A3.500 3.500 0 0 0 12 2.500zM5 11.500a7 7 0 0 0 6 6.900V21.500h2v-3.100a7 7 0 0 0 6-6.900h-2a5 5 0 0 1-10 0z',
  stop: 'M6 6h12v12H6z',
  flag: 'M5 3h2v1h11l-2.500 4.500L18 13H7v8H5z',
  pen: 'M15.500 3.500l5 5L10 19H5v-5zM4 20.500h16v1.500H4z',
  split: 'M3 5h8v14H3zm10 0h8v14h-8z',
} as const;
export type IconName = keyof typeof PATHS;

export const Icon = ({ name }: { name: IconName }) => <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>;
