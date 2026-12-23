import { SvgXml } from 'react-native-svg';
import type { TransportMode } from '@/services/transit/transport-mode';
import { colors } from '@/theme';
import { glyphAccessibility } from '../icons/icon-accessibility';
import { stationSignSvg } from './station-sign-art';

const art = {bus: stationSignSvg('bus', colors), train: stationSignSvg('train', colors), lightRail: stationSignSvg('lightRail', colors)};
export function StationSign({ mode, size, accessibilityLabel }: { mode: TransportMode; size: number; accessibilityLabel?: string }) {
  return <SvgXml xml={art[mode]} {...glyphAccessibility(accessibilityLabel)} width={size} height={size * 0.75} />;
}
