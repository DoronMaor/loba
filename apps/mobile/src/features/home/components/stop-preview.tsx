import { message } from '@/i18n/interface-locale';
import { typeSize, typeWeight } from '@/theme/typography';
import { colors, radii } from '@/theme/index';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { useMorph } from '@/animations/use-morph';
import { AppText as Text } from '@/components/ui/app-text';
import type { HomeStopPreview } from '@/features/home/api/home-transit';
import { StationSign } from '@/components/transit/station-sign';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { GhostBar } from '@/components/ui/ghost-loader';
import { Icon } from '@/components/icons/icon';

import { atlasCopy as t } from '@/i18n/interface-locale';
const sourceLabel = {static: ['Stop information','פרטי תחנה'], sample: ['Departures','יציאות'], scheduled: ['Scheduled only','לוח זמנים בלבד'], realtime: ['Live departures','יציאות בזמן אמת']} as const;

export function StopPreview({ stop, onOpen, onDismiss, bottom }: {
  stop: HomeStopPreview;
  onOpen: () => void;
  onDismiss: () => void;
  bottom?: ViewStyle['bottom'];
}) {
  const morph = useMorph();
  const loading = stop.departures.length === 0 && stop.boardState === 'loading';

  return (
    <Animated.View
      layout={morph.layout}
      entering={morph.entering}
      exiting={morph.exiting}
      style={[styles.card, bottom !== undefined && { position: 'absolute', bottom }]}
    >
      <View style={styles.header}>
        <StationSign mode={stop.mode} size={32} />
        <View style={styles.nameBlock}>
          <Text accessibilityRole="header" numberOfLines={2} style={styles.name}>{stop.name}</Text>
          <Text style={styles.meta}>{message('stop')}{stop.number} · {t(sourceLabel[stop.source][0],sourceLabel[stop.source][1])}</Text>
        </View>
        <FeedbackPressable accessibilityRole="button" accessibilityLabel={t(`View stop: ${stop.name}`, `הצגת תחנה: ${stop.name}`)} onPress={onOpen} style={styles.openTarget}>
          <View style={styles.openPill}>
            <Text style={styles.openText}>{message('viewStop')}</Text>
          </View>
        </FeedbackPressable>
        <FeedbackPressable accessibilityRole="button" accessibilityLabel={message('closeStationPreview')} onPress={onDismiss} style={styles.closeTarget}>
          <View style={styles.closeCircle}>
            <Icon name="close" size={16} color={colors.ink} />
          </View>
        </FeedbackPressable>
      </View>
      {loading ? (
        <View accessible accessibilityLabel={message('loadingDepartures')} accessibilityState={{ busy: true }} style={styles.loading}>
          <GhostBar width="42%" height={4} />
        </View>
      ) : (
        <Animated.View key={stop.id} entering={morph.entering} style={styles.board}>
          {!!stop.servingLines?.length && <Text style={styles.meta}>{t('Lines: ','קווים: ')}{stop.servingLines.map(line=>line.id).join(' · ')}</Text>}
          {stop.departures.length ? stop.departures.map((departure) => (
            <View key={departure.id} accessible accessibilityLabel={message('departure', {line: departure.line, destination: departure.destination, count: departure.minutes})} style={styles.departure}>
              <Text style={[styles.line, { color: departure.color }]}>{departure.line}</Text>
              <Text style={styles.destination}>{departure.destination}</Text>
              <Text style={styles.minutes}>{departure.minutes} {message('min')}</Text>
            </View>
          )) : (
            <Text accessibilityLiveRegion="polite" style={styles.meta}>
              {stop.boardState==='unavailable'?message('departuresUnavailable'):message('noUpcomingDepartures')}
            </Text>
          )}
        </Animated.View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: 'center', width: '92%', maxWidth: 430,
    padding: 12, gap: 5, borderRadius: 19, borderWidth: 1, borderColor: colors.glassBorder,
    backgroundColor: colors.glassSurface, boxShadow: `0px 8px 24px ${colors.shadow}`,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  loading: { paddingVertical: 4 },
  board: { gap: 5 },
  nameBlock: { flex: 1, gap: 2 },
  name: { color: colors.ink, fontSize: typeSize.cardTitle, fontWeight: typeWeight.extrabold },
  meta: { color: colors.inkSubtle, fontSize: typeSize.hint },
  departure: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 28 },
  line: { minWidth: 31, textAlign: 'center', paddingHorizontal: 5, paddingVertical: 4, overflow: 'hidden', borderRadius: 6, backgroundColor: colors.surfaceMuted, fontWeight: typeWeight.extrabold, fontSize: typeSize.hint },
  destination: { flex: 1, color: colors.inkMuted, fontSize: typeSize.label },
  minutes: { color: colors.ink, fontWeight: typeWeight.extrabold, fontSize: typeSize.label },
  openTarget: { justifyContent: 'center', alignItems: 'center', minHeight: 44 },
  openPill: { justifyContent: 'center', alignItems: 'center', backgroundColor: colors.atlasSoft, borderRadius: radii.pill, paddingHorizontal: 14, minHeight: 36 },
  openText: { color: colors.ink, fontWeight: typeWeight.extrabold, fontSize: typeSize.label },
  closeTarget: { justifyContent: 'center', alignItems: 'center', width: 44, height: 44 },
  closeCircle: { justifyContent: 'center', alignItems: 'center', width: 36, height: 36, borderRadius: radii.pill, backgroundColor: colors.surfaceMuted },
});
