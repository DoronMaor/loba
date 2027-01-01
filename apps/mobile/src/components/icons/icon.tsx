import { railGlyphs } from '../transit/station-sign-art';
import { glyphAccessibility } from './icon-accessibility';
import { useTheme } from '@/theme';
import Svg, { Path } from 'react-native-svg';

import {baseIconPaths} from './icon-art';
export const iconPaths = {...baseIconPaths, ...railGlyphs};

// Filled silhouettes vs rounded outlines.
export function iconPaint(name: keyof typeof iconPaths, color: string) {
  return name === 'walk' || name === 'starFilled'
    ? { fill: color, stroke: 'none' }
    : { fill: 'none', stroke: color };
}

export function Icon({ name, size, color, accessibilityLabel, strokeWidth }: {
  name: keyof typeof iconPaths;
  size: number;
  color?: string;
  accessibilityLabel?: string;
  strokeWidth?: number;
}) {
  const { colors } = useTheme();
  return (
    <Svg {...glyphAccessibility(accessibilityLabel)} width={size} height={size} viewBox="0 0 32 32">
      <Path d={iconPaths[name]} {...iconPaint(name, color ?? colors.ink)} strokeWidth={strokeWidth ?? (name === 'plus' ? 4.5 : 2.1)} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
