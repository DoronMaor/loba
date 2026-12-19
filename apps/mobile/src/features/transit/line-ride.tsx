import { I18nManager, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import type { getLineRide } from '@/api/planning';
import { dayLabel, minute } from '@/api/trip-time';
import { colors, radii, spacing, typography } from '@/theme';

type Ride = NonNullable<ReturnType<typeof getLineRide>>;
type Props = { ride: Ride; color: string };

export function LineRideMap({ ride, color }: Props) {
  const { stops, board, exit } = ride;
  const points = stops.map((_, index) => {
    const t = index / (stops.length - 1);
    return { x: 28 + t * 344, y: 135 - t * 100 + 13 * Math.sin(t * 10) };
  });
  const path = points.map(({ x, y }) => x + ',' + y);
  return (
    <Svg width="100%" height="100%" viewBox="0 0 400 170">
      <Polyline points={path.join(' ')} stroke={colors.white} strokeWidth={10} fill="none" />
      <Polyline points={path.join(' ')} stroke="#929c98" strokeWidth={4} fill="none" />
      <Polyline points={path.slice(board, exit + 1).join(' ')} stroke={color} strokeWidth={6} fill="none" />
      {points.map(({ x, y }, index) => {
        const endpoint = index === board || index === exit;
        const active = index >= board && index <= exit;
        return <Circle key={index} cx={x} cy={y} r={endpoint ? 8 : 4}
          stroke={active ? color : '#929c98'} strokeWidth={endpoint ? 4 : 2}
          fill={index === exit ? color : colors.white} />;
      })}
    </Svg>
  );
}

export function LineRide({ ride, color }: Props) {
  const { leg, connection, stops, board, exit } = ride;
  const end = leg.boardTime + leg.minutes * minute;
  const overnight = new Date(end).toDateString() !== new Date(leg.boardTime).toDateString();
  return (
    <View style={styles.card}>
      <View style={styles.summary}>
        <Text accessibilityRole="header" style={styles.title}>Your ride</Text>
        <Text style={styles.label}>{leg.stops} stops · {leg.minutes} min</Text>
      </View>
      <Text style={styles.caption}>{dayLabel(leg.boardTime)} · {leg.boardAt} – {leg.alightAt}{overnight ? ' +1' : ''}</Text>
      <Text style={styles.endpoints}>{leg.from} {I18nManager.isRTL ? '←' : '→'} {leg.to}</Text>
      {stops.map((name, index) => {
        const active = index >= board && index <= exit;
        const endpoint = index === board || index === exit;
        const action = index === board ? 'Board here' : index === exit ? 'Get off here' : undefined;
        const time = index === board ? leg.boardAt : index === exit ? leg.alightAt : undefined;
        return (
          <View key={name}>
            <View accessible accessibilityLabel={[
              action ?? (active ? 'On your ride' : index < board ? 'Before boarding' : 'After your ride'),
              name, time,
            ].filter(Boolean).join(', ')}
              style={[styles.row, active && { backgroundColor: color + '0D' }]}>
              <View style={styles.track}>
                {index > 0 && <View style={[styles.before, active && index > board && { backgroundColor: color }]} />}
                {index < stops.length - 1 && <View style={[styles.after, active && index < exit && { backgroundColor: color }]} />}
                <View style={[styles.dot, active && { borderColor: color }, endpoint && styles.endpoint, index === exit && { backgroundColor: color }]} />
              </View>
              <View style={styles.body}>
                {action && <Text style={[styles.action, { color }]}>{action}</Text>}
                <Text style={endpoint ? styles.title : active ? styles.label : styles.meta}>{name}</Text>
              </View>
              {time && <Text style={styles.time}>{time}</Text>}
            </View>
            {index === exit && connection && (
              <View style={styles.row}>
                <View style={styles.track}><View style={styles.tail} /></View>
                <View style={styles.transfer}>
                  <Text style={styles.transferTitle}>{connection.minutes} min to transfer to {connection.line}</Text>
                  <Text style={styles.meta}>Walk to {connection.from} · Board at {connection.at}</Text>
                </View>
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

const connector = { position: 'absolute', width: 2, backgroundColor: colors.borderSoft } as const;
const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radii.lg, paddingVertical: spacing.md, overflow: 'hidden' },
  summary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs, flexWrap: 'wrap', paddingHorizontal: spacing.md },
  caption: { ...typography.description, marginHorizontal: spacing.md, marginTop: 3 },
  endpoints: { ...typography.body, marginHorizontal: spacing.md, marginTop: spacing.xs, marginBottom: spacing.sm },
  title: typography.cardTitle,
  label: typography.body,
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, minHeight: 36 },
  meta: typography.description,
  track: { width: 14, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  after: { ...connector, top: '50%', bottom: 0 },
  before: { ...connector, top: 0, bottom: '50%' },
  dot: { width: 9, height: 9, borderRadius: 7, borderWidth: 2, backgroundColor: colors.surface, borderColor: colors.borderSoft },
  endpoint: { width: 14, height: 14, borderWidth: 3 },
  body: { flex: 1, gap: 3, paddingVertical: 7 },
  action: { ...typography.hint, fontWeight: '700' },
  time: { ...typography.cardTitle, fontVariant: ['tabular-nums'], writingDirection: 'ltr' },
  tail: { ...connector, top: 0, bottom: 0 },
  transfer: { flex: 1, backgroundColor: colors.greenSoft, padding: spacing.sm, borderRadius: radii.sm, marginVertical: spacing.xs, gap: 3 },
  transferTitle: { ...typography.body, color: colors.green },
});
