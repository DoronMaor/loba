import { railGlyphs } from '../transit/station-sign-art';
import { glyphAccessibility } from './icon-accessibility';
import { colors } from '@/theme';
import Svg, { Path } from 'react-native-svg';

import {baseIconPaths} from './icon-art';
export const iconPaths = {...baseIconPaths, ...railGlyphs};

// The walker is a silhouette; the other glyphs use a rounded outline.
export function iconPaint(name: keyof typeof iconPaths, color: string) {
  return name === 'walk' ? { fill: color, stroke: 'none' } : { fill: 'none', stroke: color };
}

export function Icon({ name, size, color = colors.dark, accessibilityLabel, strokeWidth }: {
  name: keyof typeof iconPaths;
  size: number;
  color?: string;
  accessibilityLabel?: string;
  strokeWidth?: number;
}) {
  return (
    <Svg {...glyphAccessibility(accessibilityLabel)} width={size} height={size} viewBox="0 0 32 32">
      <Path d={iconPaths[name]} {...iconPaint(name, color)} strokeWidth={strokeWidth ?? (name === 'plus' ? 4.5 : 2.1)} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
