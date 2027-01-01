import Svg, { Path } from 'react-native-svg';
import type { StopRestriction } from '@/services/api/backend-client';
import { Disclosure } from '@/components/ui/grouped-list';
import { StationSign } from '@/components/transit/station-sign';
import { Icon } from '@/components/icons/icon';
import { atlasCopy as t } from '@/components/ui/fold-atlas';
import { playHaptic } from '@/components/ui/selection-feedback';
import { typeSize, typeWeight } from '@/theme/typography';
import { memo, useCallback, useMemo, useState } from 'react';
import { runWhileForeground } from '@/lib/lifecycle/foreground-work';
import { router, useFocusEffect } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import Animated from 'react-native-reanimated';
import { useMorph } from '@/animations/use-morph';
import { transitApi, type TransitDeparture } from '@/services/transit/transit';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { radii, useTheme, themedStyles } from '@/theme/index';
import { useScheduledDepartures } from '../hooks/use-scheduled-departures';
import { GhostBar } from '@/components/ui/ghost-loader';
import { useTransitDetail } from '../hooks/transit-detail-context';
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

function PassingRows({ rows, simulated = true }: { rows: TransitDeparture[]; simulated?: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.times}>
      <Text style={styles.caption}>{simulated ? t('Next times · Simulated','הזמנים הבאים · הדמיה') : t('Scheduled departures','יציאות לפי לוח הזמנים')}</Text>
      <View style={styles.wrap}>
        {rows.map((row) => {
          const estimated = row.status !== 'Scheduled';
          const label = estimated ? t('Estimated','משוער') : t('Scheduled','מתוכנן');
          return (
            <View key={row.time} accessible accessibilityLabel={[row.expected, label, ...(simulated ? [t('simulated','הדמיה')] : [])].join(', ')}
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

const gtfsClockFormatters = new Map<string, Intl.DateTimeFormat>();
function getGtfsClock(locale: string) {
  let formatter = gtfsClockFormatters.get(locale);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, {timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'});
    gtfsClockFormatters.set(locale, formatter);
  }
  return formatter;
}

function GtfsPassingTimes({ routeId, stopId }: { routeId: string; stopId: string }) {
  const styles = useStyles();
  const detail = useTransitDetail();
  const board = useScheduledDepartures(stopId, undefined, detail?.active ?? true, routeId);
  if (board.isPending) return (
    <View accessible accessibilityLabel={t('Loading departures…','זמני היציאה בטעינה…')}
      accessibilityState={{busy: true}} style={styles.wrap}>
      {[0, 1, 2, 3].map(index => <GhostBar key={index} width={60} height={42} />)}
    </View>
  );
  const clock = getGtfsClock(t('en-GB','he'));
  const rows = new Map<string, TransitDeparture>();
  for (const departure of board.data?.departures ?? []) {
    if (departure.routeId !== routeId) continue;
    const date = new Date(departure.departureAt);
    if (!Number.isFinite(date.getTime())) continue;
    const time = clock.format(date);
    rows.set(time, {line: departure.line, time, expected: time, status: 'Scheduled'});
    if (rows.size === 4) break;
  }
  return <PassingRows rows={Array.from(rows.values())} simulated={false} />;
}

function restrictionLabel(rule?: StopRestriction) {
  switch (rule) {
    case 'pickup_only': return t('Pickup only','איסוף בלבד');
    case 'dropoff_only': return t('Drop-off only','הורדה בלבד');
    case 'no_service': return t('No pickup or drop-off','אין איסוף או הורדה');
  }
}

function AccessMarker({ rule, color, filled }: {rule: StopRestriction; color: string; filled?: boolean}) {
  const { colors } = useTheme();
  if (rule === 'no_service') return <Icon name="warning" color={color} size={17} />;
  return (
    <Svg width={16} height={16} viewBox="0 0 16 16" accessible={false}>
      <Path d={rule === 'pickup_only' ? 'M8 2L15 14H1Z' : 'M1 2H15L8 14Z'}
        stroke={color} strokeWidth={2} strokeLinejoin="round" fill={filled ? color : colors.surface} />
    </Svg>
  );
}

export function StopSection({restriction, height}: {restriction?: StopRestriction; height: number}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={[styles.section, {height}]} accessible accessibilityRole="header">
      <View style={styles.sectionMarker}>
        {restriction ? <AccessMarker rule={restriction} color={colors.ink} /> : <View style={styles.regular} />}
      </View>
      <Text style={styles.ruleText}>{restrictionLabel(restriction) ?? t('Stops','תחנות')}</Text>
    </View>
  );
}

export const LineStopRow = memo(function LineStopRow({ line, index, nearest, expanded, onSelect, reverse = false, highlight, passages, gtfs = false, onOpenStation }: {
  line: Line;
  index: number;
  nearest?: boolean;
  expanded: boolean;
  highlight?: RideHighlight;
  passages?: Record<string,TransitDeparture[]>;
  gtfs?: boolean;
  onOpenStation?: (id: string) => void;
  onSelect: (id?: string) => void;
  reverse?: boolean;
}) {
  const stops = line.stops;
  const stop = stops[index];
  const { colors } = useTheme();
  const styles = useStyles();
  const morph = useMorph();
  const detailFlow = useTransitDetail();
  const color = colors.transit[line.mode];
  const stationId = stop.stationId === undefined ? stop.id : stop.stationId;
  const inRide = highlight && index >= highlight.board && index <= highlight.exit;
  const endpoint = highlight && (index === highlight.board ? t('Board here · ','עלייה כאן · ') + highlight.boardAt : index === highlight.exit ? t('Get off here · ','ירידה כאן · ') + highlight.alightAt : undefined);
  const detail = endpoint || (stop.number ? t('Stop ','תחנה ') + stop.number : inRide ? t('On your ride','במסלול שלך') : t('On this service','בקו הזה'));
  const city = stop.city !== stops[index - 1]?.city ? stop.city : undefined;
  const approaching = line.vehicles.some(vehicle => vehicle.nextStopId === stop.id);
  const context = highlight && !inRide ? index < highlight.board ? t('Before your ride','לפני העלייה') : t('After your ride','אחרי הירידה')
    : inRide && !endpoint ? t('On your ride','במסלול שלך') : undefined;
  const restriction = restrictionLabel(stop.restriction);
  const nearby = nearest ? t('Nearest stop','התחנה הקרובה ביותר') : undefined;
  function openStation() {
    if (!stationId) return;
    playHaptic('selection');
    onOpenStation?.(stationId);
    const params = gtfs ? {id: stationId} : {id: stationId, opposite: reverse ? '1' : '0'};
    if (detailFlow) detailFlow.openStation(params);
    else router.push({pathname: '/station/[id]', params});
  }
  return (
    <View testID={`line-stop-row-${index}`} style={[styles.list, styles.row, (inRide || nearest || expanded) && styles.inRide]}>
      <View style={styles.track}>
        {index > 0 && <View style={[styles.before, { backgroundColor: !highlight || index > highlight.board && index <= highlight.exit ? color : colors.border }]} />}
        {index < stops.length - 1 && <View style={[styles.after, { backgroundColor: !highlight || index >= highlight.board && index < highlight.exit ? color : colors.border }]} />}
        {stop.restriction ? (
          <View style={styles.accessNode}>
            <AccessMarker rule={stop.restriction} filled={!!endpoint || nearest || expanded}
              color={endpoint || nearest ? colors.accent : highlight && !inRide ? colors.inkSubtle : color} />
          </View>
        ) : (
          <View style={[styles.node, { borderColor: highlight && !inRide ? colors.border : color }, (!!endpoint || expanded || nearest) && { backgroundColor: endpoint || nearest ? colors.accent : color }, !!endpoint && styles.endpoint]} />
        )}
        {approaching && <View accessible accessibilityLabel={t('Simulated vehicle approaching','רכב מתקרב בהדמיה')} style={styles.vehicle}>
          <Icon name={line.mode} size={18} color={color} />
        </View>}
      </View>
      <View style={styles.body}>
        <View style={styles.row}>
          <FeedbackPressable accessibilityRole="button" accessibilityLabel={[stop.name, detail, restriction, nearby, context].filter(Boolean).join(', ')}
            accessibilityState={{ expanded }} style={styles.toggle}
            onPress={() => { playHaptic('selection'); onSelect(expanded ? undefined : stop.id); }}>
            <View style={styles.body}>
              {!!city && <Text variant="atlasKicker">{city}</Text>}
              {!!nearby && <Text style={[styles.caption, styles.green]}>{nearby}</Text>}
              <Text style={[styles.name, !!highlight && !inRide && styles.quiet]}>{stop.name}</Text>
              {!!endpoint && <Text style={[styles.caption, styles.green]}>{endpoint}</Text>}
              {expanded && !stationId && !!stop.number && <Text style={styles.number}>#{stop.number}</Text>}
            </View>
            {!expanded && <Icon name="chevronDown" size={16} color={colors.inkMuted} />}
          </FeedbackPressable>
          {expanded && !!stationId && (
            <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('Station details','פרטי התחנה')}
              accessibilityHint={stop.name} style={styles.stationLink} onPress={openStation}>
              {stop.number ? <Text style={styles.number}>#{stop.number}</Text> : <StationSign mode={line.mode} size={24} />}
              <Disclosure />
            </FeedbackPressable>
          )}
        </View>
        {expanded && <Animated.View entering={morph.entering}>
          {stop.noPickup ? null
            : passages ? <PassingRows rows={passages[stop.id] ?? []} simulated={false} /> : gtfs && stationId ? <GtfsPassingTimes routeId={line.id} stopId={stationId} /> : stationId ? <PassingTimes lineId={line.id} stopId={stationId} reverse={reverse} /> : <Text style={styles.caption}>{t('No station details available for this planned stop.','אין מידע על תחנת המסלול הזו.')}</Text>}
        </Animated.View>}
      </View>
    </View>
  );
});

const useStyles = themedStyles(({ atlas, colors, typography }) => StyleSheet.create({
  section: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8,
    backgroundColor: atlas.paper, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  sectionMarker: { width: 22, alignItems: 'center' },
  regular: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: colors.ink },
  accessNode: { marginTop: 21, backgroundColor: atlas.paper, borderRadius: 8 },
  ruleText: { color: colors.ink, flexShrink: 1, fontSize: typeSize.hint, fontWeight: typeWeight.semibold },
  quiet: { color: colors.inkSubtle },
  vehicle: { position: 'absolute', top: 0, backgroundColor: atlas.paper, borderRadius: radii.pill },
  list: { paddingHorizontal: 8, backgroundColor: atlas.paper },
  inRide: { backgroundColor: colors.accentSoft },
  endpoint: { width: 14, height: 14, borderRadius: 3, marginTop: 22 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  track: { alignSelf: 'stretch', width: 22, alignItems: 'center' },
  before: { position: 'absolute', top: 0, height: 29, width: 3 },
  after: { position: 'absolute', top: 29, bottom: 0, width: 3 },
  node: { marginTop: 23, width: 12, height: 12, borderRadius: 6, borderWidth: 2, backgroundColor: colors.surface },
  body: { flex: 1, gap: 2 },
  toggle: { flex: 1, flexDirection: 'row', gap: 8, alignItems: 'center', minHeight: 58, paddingVertical: 7 },
  name: typography.body,
  caption: { ...typography.description, fontSize: typeSize.hint },
  times: { gap: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, paddingBottom: 12 },
  time: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 4, paddingVertical: 8, gap: 3, backgroundColor: colors.surfaceMuted, borderRadius: radii.sm },
  value: { fontSize: typeSize.body, fontWeight: typeWeight.bold, color: colors.inkMuted, writingDirection: 'ltr', fontVariant: ['tabular-nums'] },
  source: { fontSize: typeSize.tiny, color: colors.inkMuted, fontWeight: typeWeight.semibold },
  estimate: { backgroundColor: colors.accentSoft },
  green: { color: colors.accent },
  stationLink: { minHeight: 44, minWidth: 44, maxWidth: '45%', flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  number: { color: colors.inkMuted, fontSize: typeSize.label, fontWeight: typeWeight.semibold,
    writingDirection: 'ltr', fontVariant: ['tabular-nums'], flexShrink: 1 },
}));
