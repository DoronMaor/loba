import { glyphAccessibility } from './icon-accessibility';
import { transportColors, type TransportMode } from '@/api/transport-mode';
import { colors } from '@/theme';
import Svg, { Path, Rect } from 'react-native-svg';
import { BusStopSign } from './bus-stop-sign';
import { iconPaths } from './icon';

export function StationSign({ mode, size, accessibilityLabel }: { mode: TransportMode; size: number; accessibilityLabel?: string }) {
  if (mode === 'bus') return <BusStopSign size={size} accessibilityLabel={accessibilityLabel} />;
  return (
    <Svg {...glyphAccessibility(accessibilityLabel)} width={size} height={size * 0.75} viewBox="0 0 40 30">
      <Rect width={40} height={30} rx={6} fill={colors.signFrame} />
      <Rect x={1.4} y={1.4} width={37.2} height={27.2} rx={4.7} fill={transportColors[mode]} />
      <Path d="M1.4 21.6h37.2v2.3a4.7 4.7 0 0 1-4.7 4.7H6.1a4.7 4.7 0 0 1-4.7-4.7Z" fill={colors.surfaceMuted} />
      <Path transform="translate(7.2 0.5) scale(0.8 0.68)" d={iconPaths[mode]} fill="none"
        stroke={colors.surface} strokeWidth={2.295} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
