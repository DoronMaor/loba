import { glyphAccessibility } from './icon-accessibility';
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
    'M21.7 4.5a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 0 1 6.4 0Z',
    'M17.2 9.1q1.8 0 2.9 1.7l2.6 3.8 3.4 1.3q1.5.6.9 2.1t-2.2.8l-4-1.5q-.6-.2-1-.7L18 14.4l-1.3 4.7 3.6 3.2q.6.5.9 1.2l2.5 4.2 1.4.5q1.3.5.9 1.7-.3 1-1.6 1h-2q-1.1 0-1.8-1l-3.3-5.2-3.3-2.4-2.1 3.7q-.4.8-1.1 1.3l-5.2 3.3q-1.6 1-2.6-.5-1-1.6.6-2.7l4.4-3.3 2.7-6.2 1.2-4.6-2.2 1.2-1.8 3.8q-.7 1.5-2.1.8t-.8-2.1l2.1-4.6q.3-.7 1.1-1.1l5-2.6q1.4-.7 2.9-.6Z',
  ].join(' '),
  lightRail: 'M9 5.8l6-3.5 6 3.5-6 3.5Zm6 3.5v1.2M7 10.5h15q2 0 3 2.5l3 7q1 3-2 3H6q-3 0-3-3v-5q0-4.5 4-4.5ZM3.5 18h23.6M11 11v7m7-7v7M8 23a2.5 2.5 0 0 0 5 0m7 0a2.5 2.5 0 0 0 5 0',
  train: 'M16 3c-5.7 0-8.8 2.5-9.2 7.8L6.2 19c-.2 2.6 1.3 4.3 3.9 4.8L16 25l5.9-1.2c2.6-.5 4.1-2.2 3.9-4.8l-.6-8.2C24.8 5.5 21.7 3 16 3ZM10.1 8.5h11.8l.6 5.3H9.5ZM10.4 18.5h1.8m7.6 0h1.8M11 24l-4 5m14-5 4 5M9 27h14',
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

// The walker is a silhouette; the other glyphs use a rounded outline.
export function iconPaint(name: keyof typeof iconPaths, color: string) {
  return name === 'walk' ? { fill: color, stroke: 'none' } : { fill: 'none', stroke: color };
}

export function Icon({ name, size, color = colors.dark, accessibilityLabel }: {
  name: keyof typeof iconPaths;
  size: number;
  color?: string;
  accessibilityLabel?: string;
}) {
  return (
    <Svg {...glyphAccessibility(accessibilityLabel)} width={size} height={size} viewBox="0 0 32 32">
      <Path d={iconPaths[name]} {...iconPaint(name, color)} strokeWidth={name === 'plus' ? 4.5 : 2.1} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
