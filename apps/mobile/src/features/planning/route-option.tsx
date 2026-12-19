import { I18nManager, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { PreviewRoute } from '@/api/planning';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { Icon } from '@/components/icon';
import { colors } from '@/theme';

const tones = {
  recommended: ['#279451', '#b8e5c5'],
  fastest: ['#426ed1', '#c7d7f9'],
  direct: ['#6964b3', '#d8d7f4'],
};

export function RouteOption({ route, arriveBy, onSelect }: {
  route: PreviewRoute;
  arriveBy?: boolean;
  onSelect?: () => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const { departuresAt } = route;
  const overnight = new Date(route.departure).toDateString() !== new Date(route.arrival).toDateString();
  const stacked = width < 365 || fontScale > 1.1 || overnight;
  const recommended = route.id === 'recommended';
  const [accent, soft] = tones[route.id];
  const access = route.pickupMinutes + route.walkMinutes;
  const tight = route.nextBusMinutes < access;
  const bus = route.legs.find((leg) => leg.kind === 'bus');
  const boarding = bus && 'boardAt' in bus ? 'Bus at ' + bus.boardAt : 'Bus in ' + route.nextBusMinutes + ' min';
  const transfers = route.transferLine ? '1 transfer' : 'No transfers';
  const steps = route.legs.filter((leg) => leg.kind !== 'transfer');
  const summary = (
    <>
      {recommended && (
        <View style={[styles.tag, stacked && styles.inlineTag]}>
          <Icon name="check" size={17} color="#19723c" />
          <Text style={styles.tagText}>{route.name}</Text>
        </View>
      )}
      <View style={[styles.main, stacked && styles.stacked]}>
        <View style={[styles.timing, recommended && styles.tint, stacked && styles.horizontal]}>
          <Text style={styles.duration}>{route.minutes} <Text style={styles.unit}>min</Text></Text>
          <Text style={styles.times}>{overnight && arriveBy ? 'Previous day ' : ''}{departuresAt} {I18nManager.isRTL ? '←' : '→'} {route.arrivalAt}{overnight && !arriveBy ? ' +1' : ''}</Text>
        </View>
        <View style={[styles.journey, !stacked && styles.flex]}>
          <View style={styles.steps}>
            {steps.map((leg, index) => (
              <View key={index} style={styles.step}>
                {index > 0 && <Text style={styles.separator}>{I18nManager.isRTL ? '‹' : '›'}</Text>}
                {'line' in leg ? (
                  <View style={[styles.badge, { borderBottomColor: accent }]}>
                    <Icon name={leg.kind} size={17} />
                    <Text style={styles.line}>{leg.line}</Text>
                  </View>
                ) : leg.kind === 'private' ? (
                  <Text style={styles.small}>{index === 0 ? 'Pickup' : 'Drop-off'}</Text>
                ) : (
                  <>
                    <Icon name="walk" size={17} />
                    <Text style={styles.small}>{leg.duration}m</Text>
                  </>
                )}
              </View>
            ))}
          </View>
          <View style={styles.bar}>
            {route.legs.map((leg, index) => (
              <View key={index} style={[styles.segment, {
                flex: 'minutes' in leg ? leg.minutes : leg.duration,
                backgroundColor: 'line' in leg ? accent : soft,
              }]} />
            ))}
          </View>
        </View>
      </View>
      <View style={styles.footer}>
        <Text style={styles.note}>{!recommended && route.name + ' · '}{transfers}</Text>
        <Text style={[styles.note, tight && styles.caution]}>{boarding}</Text>
      </View>
      {(tight || !onSelect) && (
        <Text style={[styles.detail, tight && styles.caution]}>
          {tight ? `Needs ${access} min to reach the stop. Next bus adds ${route.missedBusDelayMinutes} min.`
            : `Miss this bus? Arrive ${route.missedBusDelayMinutes} min later.`}
        </Text>
      )}
    </>
  );
  const style = [styles.card, recommended && styles.primary];
  const label = [
    route.name, route.minutes + ' minutes', 'Depart ' + departuresAt + (overnight && arriveBy ? ' previous day' : ''), 'Arrive ' + route.arrivalAt + (overnight && !arriveBy ? ' next day' : ''),
    ...steps.map((leg) => 'line' in leg ? leg.kind + ' ' + leg.line : leg.label),
    transfers, boarding,
    tight ? 'Needs ' + access + ' minutes to reach the stop' : '',
  ].join('. ');
  return onSelect ? (
    <FeedbackPressable testID={'route-' + route.id} accessibilityRole="button"
      accessibilityLabel={label} accessibilityHint="Show the map and itinerary" style={style} onPress={onSelect}>
      {summary}
    </FeedbackPressable>
  ) : <View style={style}>{summary}</View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 18, borderColor: '#e3e5e9', borderWidth: 1, padding: 6, boxShadow: '0 3px 8px #151b1810' },
  primary: { borderColor: '#c9e9ce', backgroundColor: '#f2fbf3', paddingTop: 17 },
  tag: { position: 'absolute', top: -14, start: 6, flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 5, paddingHorizontal: 12, borderRadius: 20, backgroundColor: '#d5f5dc' },
  inlineTag: { position: 'relative', alignSelf: 'flex-start', top: 0, start: 0, marginBottom: 6 },
  tagText: { color: '#124126', fontSize: 13, fontWeight: '700' },
  main: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  timing: { backgroundColor: '#f6f6f9', paddingHorizontal: 10, paddingVertical: 12, borderRadius: 13, gap: 4 },
  tint: { backgroundColor: '#e4f7e8' },
  horizontal: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' },
  duration: { fontSize: 28, fontWeight: '800', color: colors.inkStrong, fontVariant: ['tabular-nums'] },
  unit: { fontSize: 18 },
  times: { fontSize: 13, fontWeight: '500', fontVariant: ['tabular-nums'], color: '#363b41' },
  journey: { gap: 10, paddingHorizontal: 5 },
  flex: { flex: 1 },
  steps: { flexDirection: 'row', gap: 3, flexWrap: 'wrap', alignItems: 'center' },
  step: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  separator: { color: '#71767a', fontSize: 17, marginEnd: 1 },
  badge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderWidth: 1, borderColor: '#dce1e4', borderBottomWidth: 2, borderRadius: 7, paddingHorizontal: 4, paddingVertical: 3, gap: 2 },
  line: { color: colors.inkStrong, fontSize: 14, fontWeight: '700' },
  small: { color: colors.ink, fontSize: 12, fontWeight: '500' },
  bar: { flexDirection: 'row', gap: 2 },
  segment: { height: 6, borderRadius: 4 },
  footer: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, justifyContent: 'space-between', paddingHorizontal: 9, paddingTop: 7, paddingBottom: 5 },
  note: { fontSize: 13, color: '#505760', fontWeight: '500' },
  detail: { fontSize: 13, color: colors.inkMuted, paddingHorizontal: 9, paddingBottom: 6 },
  caution: { color: colors.amber, fontWeight: '600' },
});
