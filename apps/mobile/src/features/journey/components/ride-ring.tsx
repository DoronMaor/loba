import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import type { JourneyStep } from '@/services/journey/journey';
import { colors, useTheme } from '@/theme/index';

export function rideAccent(step: JourneyStep) {
  return step.action === 'Walk faster' || step.action === 'Get off next' ? colors.warningBright : colors.accentBright;
}

export function RideRing({ size, progress, color, children }: {
  size: number; progress: number; color: string; children: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg pointerEvents="none" width={size} height={size} viewBox="0 0 200 200" style={StyleSheet.absoluteFill}>
        {Array.from({ length: 8 }, (_, index) => (
          <Circle key={index} cx="100" cy="100" r="86" stroke={index <= Math.floor(progress * 7) ? color : colors.inkMuted}
            strokeWidth={12} strokeDasharray={[50, 540]} strokeLinecap="round" fill="none"
            rotation={index * 45 - 84} origin="100,100" />
        ))}
      </Svg>
      {children}
    </View>
  );
}
