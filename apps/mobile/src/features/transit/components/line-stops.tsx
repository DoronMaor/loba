import { Icon } from '@/components/icons/icon';
import { stopIndexById } from '../lib/stop-index';
import { atlasCopy as t } from '@/components/ui/fold-atlas';
import { typeSize, typeWeight } from '@/theme/typography';
import { transportColors } from '@/services/transit/transport-mode';
import { useCallback, useMemo, useState } from 'react';
import { runWhileForeground } from '@/lib/lifecycle/foreground-work';
import { router, useFocusEffect } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import Animated from 'react-native-reanimated';
import { useMorph } from '@/animations/use-morph';
import { transitApi, type TransitDeparture } from '@/services/transit/transit';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { atlas, colors, radii, typography } from '@/theme/index';
import type { Line, RideHighlight } from '../lib/line-model';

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
      <Text style={styles.caption}>{t('Next times · Simulated','הזמנים הבאים · הדמיה')}</Text>
      <View style={styles.wrap}>
        {rows.map((row) => {
          const estimated = row.status !== 'Scheduled';
          const label = estimated ? t('Estimated','משוער') : t('Scheduled','מתוכנן');
          return (
            <View key={row.time} accessible accessibilityLabel={`${row.expected}, ${label}, ${t('simulated','הדמיה')}`}
              style={[styles.time, estimated && styles.estimate]}>
              <Text style={[styles.value, estimated && styles.green]}>{row.expected}</Text>
              <Text style={[styles.source, estimated && styles.green]}>{label}</Text>
            </View>
          );
        })}
        {!rows.length && <Text style={styles.caption}>{t('Departure times unavailable for this stop.','זמני היציאה מתחנה זו אינם זמינים.')}</Text>}
      </View>
    </View>
  );
}

type StopRow = { id: string; name: string; number?: string; minutes?: number; stationId?: string | null };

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
  const nextIndex = stopIndexById(stops, next);
  return (
    <View style={styles.list}>
      {stops.map((stop, index) => {
        const expanded = stop.id === selectedId;
        const current = stop.id === next;
        const stationId = stop.stationId === undefined ? stop.id : stop.stationId;
        const inRide = highlight && index >= highlight.board && index <= highlight.exit;
        const endpoint = highlight && (index === highlight.board ? t('Board here · ','עלייה כאן · ') + highlight.boardAt : index === highlight.exit ? t('Get off here · ','ירידה כאן · ') + highlight.alightAt : undefined);
        const detail = endpoint || (next ? current ? t('Next','התחנה הבאה') : index < nextIndex ? t('Passed','התחנה הקודמת') : (stop.minutes == null ? t('On this service','בקו הזה') : stop.minutes + t(' min',' דק׳'))
          : stop.number ? t('Stop ','תחנה ') + stop.number : inRide ? t('On your ride','במסלול שלך') : t('On this service','בקו הזה'));
        function openStation(timetable: boolean) {
          setMenu(false);
          if (timetable && onTimetable) return onTimetable(stop.id);
          if (!stationId) return;
          router.push({ pathname: '/station/[id]', params: { id: stationId, opposite: reverse ? '1' : '0',
            ...(timetable ? { timetable: line.id } : {}) } });
        }
        return (
          <Animated.View key={stop.id} layout={morph.layout} style={[styles.row, inRide && styles.inRide]}>
            <View style={styles.track}>
              {index > 0 && <View style={[styles.before, { backgroundColor: !highlight || index > highlight.board && index <= highlight.exit ? color : colors.border }]} />}
              {index < stops.length - 1 && <View style={[styles.after, { backgroundColor: !highlight || index >= highlight.board && index < highlight.exit ? color : colors.border }]} />}
              <View style={[styles.node, { borderColor: color }, (current || !!endpoint) && { backgroundColor: color }, !!endpoint && styles.endpoint]} />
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
                  {!expanded && <Icon name="chevronDown" size={16} color={colors.inkMuted} />}
                </FeedbackPressable>
                {expanded && (!!stationId || !!onTimetable) && <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('Options for ','אפשרויות עבור ') + stop.name}
                  accessibilityState={{ expanded: menu }} onPress={() => setMenu(!menu)} style={styles.more}>
                  <Icon name="ellipsis" size={18} color={colors.inkMuted} />
                </FeedbackPressable>}
              </View>
              {expanded && <Animated.View entering={morph.entering}>
                {passages ? <PassingRows rows={passages[stop.id] ?? []} /> : stationId ? <PassingTimes lineId={line.id} stopId={stationId} reverse={reverse} /> : <Text style={styles.caption}>{t('No station details available for this planned stop.','אין מידע על תחנת המסלול הזו.')}</Text>}
                {menu && <View style={styles.wrap}>
                  {!!stationId && <FeedbackPressable accessibilityRole="button" style={styles.option} onPress={() => openStation(false)}>
                    <Text style={styles.action}>{t('Station details','פרטי התחנה')}</Text>
                  </FeedbackPressable>}
                  <FeedbackPressable accessibilityRole="button" style={styles.option} onPress={() => openStation(true)}>
                    <Text style={styles.action}>{t('Timetable','לוח זמנים')}</Text>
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
  list: { backgroundColor: atlas.paper },
  inRide: { backgroundColor: colors.atlasSoft },
  endpoint: { width: 14, height: 14, borderRadius: 3, marginTop: 22 },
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
  estimate: { backgroundColor: colors.accentSoft },
  green: { color: colors.accent },
  option: { flexGrow: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radii.sm, borderWidth: 1, borderColor: colors.border },
  action: { ...typography.body, fontSize: typeSize.description },
});
