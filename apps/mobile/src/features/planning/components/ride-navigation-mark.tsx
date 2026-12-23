import Svg, { Path } from 'react-native-svg';
import { colors } from '@/theme/index';

export function RideNavigationMark({ color = colors.brandGreen, opacity = 1 }: { color?: string; opacity?: number }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" accessible={false} aria-hidden>
      <Path opacity={opacity} d="M21 3 3 11l8 2 2 8Z" fill={color} stroke={color} strokeWidth={2} strokeLinejoin="round" />
    </Svg>
  );
}
