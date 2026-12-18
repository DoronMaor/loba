import Svg, { Path } from 'react-native-svg';

const paths = {
  profile: 'M16 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm-9 15v-3a9 9 0 0 1 18 0v3',
  calendar: 'M18 27H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4M4 11h11M9 2v6M19 2v6M30 22a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-4v4h3',
  search: 'M21 14a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 7 7',
  bus: 'M6 25V9a5 5 0 0 1 5-5h10a5 5 0 0 1 5 5v16H6Zm0-14h20M6 21h20M8 25v3m16-3v3M10 23h1m10 0h1',
  locate: 'M26 16a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM16 2v6m0 16v6M2 16h6m16 0h6',
  plus: 'M16 5v22M5 16h22',
  stop: 'M9 7h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z',
};

export function Icon({ name, size, color = '#161817' }: {
  name: keyof typeof paths;
  size: number;
  color?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Path d={paths[name]} fill="none" stroke={color} strokeWidth={name === 'plus' ? 4.5 : 2.1} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
