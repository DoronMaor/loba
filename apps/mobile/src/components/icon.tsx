import { colors } from '@/theme';
import Svg, { Path } from 'react-native-svg';

export const iconPaths = {
  expand: 'M5 13V5h8M19 5h8v8M27 19v8h-8M13 27H5v-8',
  close: 'M7 7l18 18M25 7L7 25',
  dot: 'M16 6a10 10 0 1 0 0 20 10 10 0 1 0 0-20',
  flag: 'M7 29V4m0 1c7-5 11 5 19 0v14c-8 5-12-5-19 0',
  swap: 'M9 26V5L3 11M9 5l6 6M23 6v21l6-6m-6 6-6-6',
  car: 'M4 15l4-9h16l4 9v10H4ZM4 15h24M8 20h2m12 0h2M7 25v3m18-3v3',
  walk: [
    'M22.5 4.8a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
    'M17.6 10q1.5.3 2.4 1.9l2.3 3.7 3.9-1.4q2.1-.7 2.6 1t-1.4 2.4l-5 1.9q-1.4.5-2.3-.6l-2.3-2.6-1.3 3.1 4.9 2.9q.7.4 1 1.2l1.9 4.3 2 .1q1.6.1 1.6 1.8H22l-2.8-5-5-2.4-3.2 4.1q-.6.7-1.6.7H4.2q-1.7 0-1.6-1.7t1.7-1.6l4-.3 3-5.4 1.7-5-2.9 1.2-1.9 3.2q-.9 1.6-2.4.8t-.6-2.5l2.2-4q.4-.7 1.2-1.1l5.1-2.4q1.9-.9 3.9-.3Z',
  ].join(' '),
  lightRail: 'M10 6l6-4 6 4-6 3Zm6 3v2M7 14q0-3 3-3h12q3 0 3 3v9H7ZM7 18h18M11 23l-4 6m14-6 4 6M10 26h12',
  train: 'M7 21V8q0-5 9-5t9 5v13q0 3-3 3H10q-3 0-3-3ZM7 15h18M16 6v9M11 20h1m8 0h1M12 24l-5 5m13-5 5 5',
  check: 'M5 16l7 7L27 8',
  home: 'M4 14 16 4l12 10v14h-9v-9h-6v9H4Z',
  work: 'M4 10h24v17H4ZM11 10V5h10v5M4 16q12 6 24 0M16 17v4',
  pin: 'M16 29S6 19 6 13a10 10 0 1 1 20 0c0 6-10 16-10 16ZM20 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  map: 'M3 7l9-4 8 4 9-4v22l-9 4-8-4-9 4ZM12 3v22M20 7v22',
  profile: 'M16 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm-9 15v-3a9 9 0 0 1 18 0v3',
  calendar: 'M18 27H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4M4 11h11M9 2v6M19 2v6M30 22a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-4v4h3',
  search: 'M21 14a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 7 7',
  bus: 'M6 25V9a5 5 0 0 1 5-5h10a5 5 0 0 1 5 5v16H6Zm0-14h20M6 21h20M8 25v3m16-3v3M10 23h1m10 0h1',
  locate: 'M26 16a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM16 2v6m0 16v6M2 16h6m16 0h6',
  plus: 'M16 5v22M5 16h22',
  stop: 'M9 7h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z',
};

export function Icon({ name, size, color = colors.dark }: {
  name: keyof typeof iconPaths;
  size: number;
  color?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Path d={iconPaths[name]} fill="none" stroke={color} strokeWidth={name === 'plus' ? 4.5 : 2.1} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
