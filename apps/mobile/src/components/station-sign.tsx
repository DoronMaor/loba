import type { TransportMode } from '@/api/transport-mode';
import { colors } from '@/theme';
import Svg, { Path, Rect } from 'react-native-svg';
import { BusStopSign } from './bus-stop-sign';
import { iconPaths } from './icon';

export function StationSign({ mode, size }: { mode: TransportMode; size: number }) {
  if (mode === 'bus') return <BusStopSign size={size} />;
  return (
    <Svg width={size} height={size * 0.75} viewBox="0 0 40 30">
      <Rect width={40} height={30} rx={6} fill={colors.signFrame} />
      <Rect x={1.4} y={1.4} width={37.2} height={27.2} rx={4.7} fill={colors.rail} />
      <Path transform="translate(5.6 0.6) scale(0.9)" d={iconPaths[mode]} fill="none"
        stroke={colors.surface} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
