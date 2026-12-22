import { glyphAccessibility } from './icon-accessibility';
import { colors } from '@/theme';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export function BusStopSign({ size = 24, accessibilityLabel }: { size?: number; accessibilityLabel?: string }) {
  return (
    <Svg {...glyphAccessibility(accessibilityLabel)} width={size} height={size * 0.75} viewBox="0 0 40 30">
      <Rect width={40} height={30} rx={6} fill={colors.signFrame} />
      <Rect x={1.4} y={1.4} width={37.2} height={27.2} rx={4.7} fill={colors.bus} />
      <Path d="M1.4 21.6h37.2v2.3a4.7 4.7 0 0 1-4.7 4.7H6.1a4.7 4.7 0 0 1-4.7-4.7Z" fill={colors.busSignStripe} />
      <Path d="M6 15c0-5 2-9 6-9h18a3.5 3.5 0 0 1 3.5 3.5V15a2 2 0 0 1-2 2h-1.2a2.7 2.7 0 0 0-5.3 0H14a2.7 2.7 0 0 0-5.3 0H7.5C6.5 17 6 16.4 6 15Z" fill={colors.surface} />
      <Path d="M7.5 13.7c.4-3.7 1.8-5.9 4.5-5.9h1v4.6c-2 0-4 .5-5.5 1.3ZM14.2 7.8h4.8V12h-4.8Zm6 0h4.9V12h-4.9Zm6.1 0h3.5a2.2 2.2 0 0 1 2.2 2.2v2h-5.7Z" fill={colors.bus} />
      <Circle cx={11.35} cy={17.1} r={1.75} fill={colors.surface} />
      <Circle cx={27.65} cy={17.1} r={1.75} fill={colors.surface} />
    </Svg>
  );
}
