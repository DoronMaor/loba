import { TimelineStroke } from '@/components/transit/timeline-stroke';
import { walkingInstruction } from '@/i18n/transport-copy';
import { sameLocalDay } from '@/lib/time/trip-time';
import { forwardChevron, interfaceDirection } from '@/i18n/interface-locale';
import { typeWeight } from '@/theme/typography';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { AppText, type AppTextProps } from '@/components/ui/app-text';
import type { PreviewRoute, RouteLeg } from '@/services/planning/planning';
import { getConnectionWindow } from '@/lib/time/connection-window';
import { AtlasFact, AtlasHeading, AtlasNote, atlasLeadingTextAlign, isolateTransitValue, atlasCopy as t } from '@/components/ui/fold-atlas';
import { ServiceBadge } from '@/components/transit/service-badge';
import { modeName, routeFareLabel, transitDay } from '../lib/planning-labels';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { Icon } from '@/components/icons/icon';
import { colors, radii, spacing, useTheme, themedStyles } from '@/theme/index';

function Text({ style, ...props }: AppTextProps) {
  return <AppText {...props} style={[style, { textAlign: atlasLeadingTextAlign() }]} />;
}

type Transit = Extract<RouteLeg, { line: string }>;

function Stop({ action, name, time, color = colors.ink, endpoint }: {
  action: string;
  name: string;
  time: string;
  color?: string;
  endpoint: 'start' | 'board' | 'exit' | 'end';
}) {
  const styles = useStyles();
  return (
    <View accessible accessibilityLabel={`${action} ${name}, ${time}`} style={styles.row}>
      <View style={styles.track}>
        {endpoint !== 'start' && <View style={[styles.before, endpoint === 'exit' && { backgroundColor: color }]} />}
        {endpoint !== 'end' && <View style={[styles.after, endpoint === 'board' && { backgroundColor: color }]} />}
        <View style={[styles.dot, { borderColor: color }, (endpoint === 'start' || endpoint === 'end') && styles.endpoint]} />
      </View>
      <View style={styles.stop}>
        <Text style={[styles.action, { color }]}>{action}</Text>
        <Text style={styles.place}>{name}</Text>
      </View>
      <Text style={styles.time}>{time}</Text>
    </View>
  );
}

function lineParams(leg: Transit, route: PreviewRoute) {
  if (!route.source) return { id: leg.line, routeId: route.id, legId: leg.legId };
  if (!leg.gtfsRouteId) return;
  return {
    id: leg.gtfsRouteId, source: 'gtfs',
    ...(leg.fromStopId && leg.toStopId && {
      fromStopId: leg.fromStopId, toStopId: leg.toStopId,
      boardAt: leg.boardAt, alightAt: leg.alightAt,
      ...(leg.stops != null && { stopCount: String(leg.stops) }),
    }),
  };
}

function TransitStep({ leg, route }: { leg: Transit; route: PreviewRoute }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const color = colors.transit[leg.kind];
  const service = modeName(leg.kind);
  const params = lineParams(leg, route);
  const toward = leg.headsign ? t('Toward ', 'לכיוון ') + isolateTransitValue(leg.headsign) : '';
  const stops = leg.stops == null ? '' : leg.stops === 1 ? t('1 stop', 'תחנה אחת') : t(`${leg.stops} stops`, `${leg.stops} תחנות`);
  const duration = t(`${leg.minutes} min`, `${leg.minutes} דק׳`);
  const range = isolateTransitValue(leg.boardAt + '–' + leg.alightAt);
  const description = [service + ' ' + leg.line, toward, range, t(`${leg.minutes} minutes`, `${leg.minutes} דקות`), stops].filter(Boolean).join(', ');
  const summary = (
    <>
      <ServiceBadge mode={leg.kind} line={leg.line} decorative />
      <View style={styles.rideInfo}>
        {!!toward && <Text style={styles.rideTitle}>{toward}</Text>}
        <Text style={styles.rideTime}>{[duration, stops, (!leg.from || !leg.to) && range].filter(Boolean).join(' · ')}</Text>
      </View>
    </>
  );
  return (
    <>
      {!!leg.from && <Stop endpoint="board" action={t('Board at','עלייה בתחנת')} name={leg.from} time={leg.boardAt} color={color} />}
      <View style={styles.row}>
        <View style={styles.track}><View style={[styles.line, { backgroundColor: color }]} /></View>
        {params ? (
          <FeedbackPressable accessibilityRole="button" style={styles.service}
            accessibilityLabel={description + t('. View line details', '. הצגת פרטי הקו')}
            onPress={() => router.push({ pathname: '/lines/[id]', params })}>
            {summary}
            <Text style={styles.chevron}>{forwardChevron()}</Text>
          </FeedbackPressable>
        ) : <View accessible accessibilityLabel={description} style={styles.service}>{summary}</View>}
      </View>
      {!!leg.to && <Stop endpoint="exit" action={t('Get off at','ירידה בתחנת')} name={leg.to} time={leg.alightAt} color={color} />}
    </>
  );
}

function Connection({ leg }: { leg: Exclude<RouteLeg, Transit> }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const transfer = leg.kind === 'transfer';
  const label = walkingInstruction(leg.label);
  return (
    <View accessible accessibilityLabel={label} style={styles.row}>
      <View style={styles.track}><TimelineStroke style={StyleSheet.absoluteFill} kind={leg.kind} /></View>
      <View style={[styles.connection, transfer && styles.transfer]}>
        {leg.kind !== 'private' && <Icon name="walk" size={18} color={transfer ? colors.accent : colors.inkMuted} />}
        <Text style={[styles.note, transfer && styles.transferText]}>{label}</Text>
      </View>
    </View>
  );
}

export function RouteItinerary({ origin, destination, route }: {
  origin: string;
  destination: string;
  route: PreviewRoute;
}) {
  const styles = useStyles();
  const textAlign = atlasLeadingTextAlign();
  const overnight = !sameLocalDay(route.departure, route.arrival);
  const access = route.pickupMinutes + route.walkMinutes;
  const first = route.legs.find(leg => 'line' in leg);
  const mode = first && modeName(first.kind).toLowerCase();
  const tight = !route.source && !!first && access >= route.nextBusMinutes;
  return (
    <>
      <View style={[styles.card, { direction: interfaceDirection() }]}>
        <AtlasHeading textAlign={textAlign} title={destination} detail={transitDay(route.departure)} />
        {!route.geometry.length && <AtlasNote>{t('Route geometry unavailable','תוואי המסלול אינו זמין')}</AtlasNote>}
        <View style={styles.summary}>
          <Text style={styles.duration}>{t(`${route.minutes} min`, `${route.minutes} דק׳`)}</Text>
          <Text style={styles.arrival}>{t('Arrive ','הגעה ')}{overnight ? transitDay(route.arrival) + t(' at ',' בשעה ') : ''}{route.arrivalAt}</Text>
        </View>
        {tight && <AtlasNote tone="warning">{t(`Allow ${access} min to reach the stop. The ${mode} leaves ${route.nextBusMinutes} min after you start.`,`נדרשות ${access} דק׳ להגעה לתחנה. זמן היציאה המתוכנן הוא ${route.nextBusMinutes} דק׳ מתחילת המסלול.`)}</AtlasNote>}
        <AtlasFact textAlign={textAlign} label={t('Fare','מחיר הנסיעה')} value={routeFareLabel(route.fare)} />
        <View style={styles.timeline}>
          <Stop endpoint="start" action={t('Leave','יציאה')} name={origin} time={route.departuresAt} />
          {route.legs.map((leg, index) => 'line' in leg
            ? <TransitStep key={index} leg={leg} route={route} />
            : <View key={index}><Connection leg={leg} />{leg.kind === 'transfer' && (() => {
              const connection = getConnectionWindow(route,index);
              if (route.source || connection?.bufferMinutes == null || connection.bufferMinutes>0) return null;
              return <AtlasNote tone="warning">{connection.bufferMinutes === 0
                ? t('No spare transfer time.','אין מרווח זמן בהחלפה.') : t('Not enough time for the transfer.','אין מספיק זמן להחלפה.')}</AtlasNote>;
            })()}</View>)}
          <Stop endpoint="end" action={overnight ? t('Arrive · ','הגעה · ') + transitDay(route.arrival) : t('Arrive','הגעה')} name={destination} time={route.arrivalAt} />
        </View>
        {!route.source && first && route.missedBusDelayMinutes !== undefined && <Text style={styles.delay}>{t(`If you miss the first ${mode}, the estimate adds ${route.missedBusDelayMinutes} min.`,`אם תחמיצו את הנסיעה הראשונה, האומדן מתאר תוספת של ${route.missedBusDelayMinutes} דק׳.`)}</Text>}
      </View>
    </>
  );
}

const useStyles = themedStyles(({ atlas, colors, typography }) => StyleSheet.create({
  card: { paddingVertical:spacing.sm, gap:spacing.xs, backgroundColor:atlas.paper },
  meta: typography.hint,
  destination: { ...typography.sectionTitle, marginTop: 4 },
  summary: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.xs, marginTop: 4 },
  duration: { ...typography.title, fontVariant: ['tabular-nums'] },
  arrival: { ...typography.body, fontVariant: ['tabular-nums'] },
  warning: { ...typography.description, color: colors.warning, marginTop: spacing.sm },
  timeline: { borderTopWidth: 1, borderTopColor: colors.border, marginTop: spacing.sm, paddingTop: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  track: { width: 14, alignSelf: 'stretch', alignItems: 'center' },
  before: { position: 'absolute', top: 0, height: 20, width: 2, backgroundColor: colors.borderSoft },
  after: { position: 'absolute', top: 20, bottom: 0, width: 2, backgroundColor: colors.borderSoft },
  dot: { marginTop: 15, width: 10, height: 10, borderRadius: 5, borderWidth: 2, backgroundColor: colors.white },
  endpoint: { backgroundColor: colors.ink },
  line: { flex: 1, width: 2, backgroundColor: colors.borderSoft },
  stop: { flex: 1, gap: 2, paddingVertical: spacing.xs },
  action: { ...typography.hint, fontWeight: typeWeight.semibold },
  place: typography.body,
  time: { ...typography.body, fontVariant: ['tabular-nums'], writingDirection: 'ltr' },
  service: { flex: 1, flexDirection: 'row', minHeight: 44, alignItems: 'center', gap: spacing.sm, paddingVertical: 4 },
  badge: { flexDirection: 'row', alignItems: 'center', borderRadius: radii.sm, paddingHorizontal: 8, paddingVertical: 5, gap: 4 },
  lineName: { ...typography.body, color: colors.white, writingDirection: 'ltr' },
  rideInfo: { flex: 1, gap: 2 },
  rideTitle: { ...typography.body, fontWeight: typeWeight.semibold },
  rideTime: typography.description,
  chevron: { ...typography.sectionTitle, color: colors.inkMuted },
  connection: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xs },
  transfer: { backgroundColor: colors.accentSoft, paddingHorizontal: spacing.sm, borderRadius: radii.sm, marginVertical: 4 },
  note: { ...typography.description, flex: 1 },
  transferText: { color: colors.accent, fontWeight: typeWeight.semibold },
  delay: { ...typography.hint, marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
}));
