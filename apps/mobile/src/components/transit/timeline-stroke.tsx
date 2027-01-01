import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { useTheme } from '@/theme';
import { isRail } from '@/services/transit/transport-mode';

export function TimelineStroke({ kind, style }: { kind: string; style: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const dotted = kind === 'walk' || kind === 'transfer';
  const color = kind === 'bus' || isRail(kind) ? colors.transit[kind] : colors.inkSubtle;
  return <View pointerEvents="none" style={style}>
    <View style={styles.stroke}>
      {dotted ? <Svg width={2} height="100%">
        <Line x1={1} x2={1} y1={1} y2="100%" stroke={color} strokeWidth={2} strokeDasharray={[0.2, 4]} strokeLinecap="round" />
      </Svg> : <View style={[styles.solid, { backgroundColor: color }]} />}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  stroke: { flex: 1, alignItems: 'center' },
  solid: { flex: 1, width: 2, borderRadius: 1 },
});
