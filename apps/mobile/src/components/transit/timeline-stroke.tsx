import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { colors } from '@/theme';
import { isRail, transportColors } from '@/services/transit/transport-mode';

export function TimelineStroke({ kind, style }: { kind: string; style: StyleProp<ViewStyle> }) {
  const dotted = kind === 'walk' || kind === 'transfer';
  const color = kind === 'bus' || isRail(kind) ? transportColors[kind] : colors.inkSubtle;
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
