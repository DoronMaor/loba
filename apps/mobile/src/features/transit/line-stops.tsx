import { typeSize, typeWeight } from '@/theme/typography';
import { transportColors } from '@/api/transport-mode';
import { useCallback, useMemo, useState } from 'react';
import { runWhileForeground } from '@/api/foreground-work';
import { router, useFocusEffect } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import Animated from 'react-native-reanimated';
import { useMorph } from '@/animations/use-morph';
import { transitApi, type TransitDeparture } from '@/api/transit';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { colors, radii, typography } from '@/theme';
import type { Line } from './line-map';

export function usePassages(lineId: string, stopId: string, reverse: boolean) {
  const [now, setNow] = useState(() => new Date());
  useFocusEffect(useCallback(() => runWhileForeground(() => {
    // The simulated timetable changes only at service-clock minute boundaries.
    let timer: ReturnType<typeof setTimeout>;
    function tick() {
      setNow(new Date());
      timer = setTimeout(tick, 60_000 - Date.now() % 60_000);
    }
    tick();
    return () => clearTimeout(timer);
  }), []));
  return useMemo(() => transitApi.getLinePassages(lineId, stopId, reverse, now), [lineId, stopId, reverse, now]);
}

function PassingTimes({ lineId, stopId, reverse }: { lineId: string; stopId: string; reverse: boolean }) {
  const rows = usePassages(lineId, stopId, reverse);
  return <PassingRows rows={rows} />;
}

function PassingRows({rows}: {rows: TransitDeparture[]}) {
  return (
    <View style={styles.times}>
      <Text style={styles.caption}>Next times · Simulated</Text>
      <View style={styles.wrap}>
        {rows.map((row) => {
          const live = row.status !== 'Scheduled';
          const label = live ? 'Estimated' : 'Scheduled';
          return (
            <View key={row.time} accessible accessibilityLabel={`${row.expected}, ${label}, simulated`}
              style={[styles.time, live && styles.live]}>
              <Text style={[styles.value, live && styles.green]}>{row.expected}</Text>
              <Text style={[styles.source, live && styles.green]}>{label}</Text>
            </View>
          );
        })}
        {!rows.length && <Text style={styles.caption}>No upcoming times</Text>}
      </View>
    </View>
  );
}

type StopRow = { id: string; name: string; number?: string; minutes?: number; stationId?: string | null };
export type RideHighlight = { board: number; exit: number; boardAt: string; alightAt: string };

export function LineStops({ line, stops, selectedId, onSelect, reverse = false, next, onTimetable, highlight, passages }: {
  line: Line;
  stops: StopRow[];
  highlight?: RideHighlight;
  passages?: Record<string,TransitDeparture[]>;
  selectedId?: string;
  onSelect: (id?: string) => void;
  reverse?: boolean;
  next?: string;
  onTimetable?: (id: string) => void;
}) {
  const [menu, setMenu] = useState(false);
  const morph = useMorph();
  const color = transportColors[line.mode];
  const nextIndex = stops.findIndex((stop) => stop.id === next);
  return (
    <View style={styles.list}>
      {stops.map((stop, index) => {
        const expanded = stop.id === selectedId;
        const current = stop.id === next;
        const stationId = stop.stationId === undefined ? stop.id : stop.stationId;
        const inRide = highlight && index >= highlight.board && index <= highlight.exit;
        const endpoint = highlight && (index === highlight.board ? 'Board here · ' + highlight.boardAt : index === highlight.exit ? 'Get off here · ' + highlight.alightAt : undefined);
        const detail = endpoint || (next ? current ? 'Next' : index < nextIndex ? 'Passed' : stop.minutes + ' min'
          : stop.number ? 'Stop ' + stop.number : inRide ? 'On your ride' : 'On this service');
        function openStation(timetable: boolean) {
          setMenu(false);
          if (timetable && onTimetable) return onTimetable(stop.id);
          if (!stationId) return;
          router.push({ pathname: '/station/[id]', params: { id: stationId, opposite: reverse ? '1' : '0',
            ...(timetable ? { timetable: line.id } : {}) } });
        }
        return (
          <Animated.View key={stop.id} layout={morph.layout} style={[styles.row, inRide && {backgroundColor: color + '0D'}]}>
            <View style={styles.track}>
              {index > 0 && <View style={[styles.before, { backgroundColor: !highlight || index > highlight.board && index <= highlight.exit ? color : colors.border }]} />}
              {index < stops.length - 1 && <View style={[styles.after, { backgroundColor: !highlight || index >= highlight.board && index < highlight.exit ? color : colors.border }]} />}
              <View style={[styles.node, { borderColor: color }, (current || expanded || !!endpoint) && { backgroundColor: color }]} />
            </View>
            <View style={styles.body}>
              <View style={styles.row}>
                <FeedbackPressable accessibilityRole="button" accessibilityLabel={stop.name + ', ' + detail}
                  accessibilityState={{ expanded }} style={styles.toggle}
                  onPress={() => { setMenu(false); onSelect(expanded ? undefined : stop.id); }}>
                  <View style={styles.body}>
                    <Text style={styles.name}>{stop.name}</Text>
                    <Text style={[styles.caption, current && styles.green]}>{detail}</Text>
                  </View>
                  {!expanded && <Text style={styles.caption}>⌄</Text>}
                </FeedbackPressable>
                {expanded && (!!stationId || !!onTimetable) && <FeedbackPressable accessibilityRole="button" accessibilityLabel={'Options for ' + stop.name}
                  accessibilityState={{ expanded: menu }} onPress={() => setMenu(!menu)} style={styles.more}>
                  <Text style={styles.name}>•••</Text>
                </FeedbackPressable>}
              </View>
              {expanded && <Animated.View entering={morph.entering}>
                {passages ? <PassingRows rows={passages[stop.id] ?? []} /> : stationId ? <PassingTimes lineId={line.id} stopId={stationId} reverse={reverse} /> : <Text style={styles.caption}>No station details available for this planned stop.</Text>}
                {menu && <View style={styles.wrap}>
                  {!!stationId && <FeedbackPressable accessibilityRole="button" style={styles.option} onPress={() => openStation(false)}>
                    <Text style={styles.action}>Station details</Text>
                  </FeedbackPressable>}
                  <FeedbackPressable accessibilityRole="button" style={styles.option} onPress={() => openStation(true)}>
                    <Text style={styles.action}>Timetable</Text>
                  </FeedbackPressable>
                </View>}
              </Animated.View>}
            </View>
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { backgroundColor: colors.surface, borderRadius: radii.lg, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  track: { alignSelf: 'stretch', width: 14, alignItems: 'center' },
  before: { position: 'absolute', top: 0, height: 29, width: 3 },
  after: { position: 'absolute', top: 29, bottom: 0, width: 3 },
  node: { marginTop: 23, width: 12, height: 12, borderRadius: 6, borderWidth: 2, backgroundColor: colors.surface },
  body: { flex: 1, gap: 2 },
  toggle: { flex: 1, flexDirection: 'row', gap: 8, alignItems: 'center', minHeight: 58, paddingVertical: 7 },
  name: typography.body,
  caption: { ...typography.description, fontSize: typeSize.hint },
  more: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: colors.surfaceMuted },
  times: { gap: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, paddingBottom: 12 },
  time: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 4, paddingVertical: 8, gap: 3, backgroundColor: colors.surfaceMuted, borderRadius: radii.sm },
  value: { fontSize: typeSize.body, fontWeight: typeWeight.bold, color: colors.inkMuted, writingDirection: 'ltr', fontVariant: ['tabular-nums'] },
  source: { fontSize: typeSize.tiny, color: colors.inkMuted, fontWeight: typeWeight.semibold },
  live: { backgroundColor: colors.accentSoft },
  green: { color: colors.accent },
  option: { flexGrow: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radii.sm, borderWidth: 1, borderColor: colors.border },
  action: { ...typography.body, fontSize: typeSize.description },
});
