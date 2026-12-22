import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/app-text';
import type { JourneyStep } from '@/api/journey';
import { atlas } from '@/theme';
import { StaticMapPreview } from '@/features/home/static-map-preview';
import type { MapStop } from '@/features/home/open-free-map-config';
import { atlasCopy as t } from '@/components/fold-atlas';
import { fitRoute } from './ride-guidance';

/** Bounded, cached atlas of verified public stops. No GPS, private endpoints,
 * guessed travel line, simulated vehicle, or additional interactive map. */
export const FoldRideMap = memo(function FoldRideMap({ step, previous, width }: {
  step: JourneyStep; previous?: JourneyStep; width: number;
}) {
  const transfer = step.kind === 'transfer';
  const height = step.action === 'Get off next' ? 84 : transfer ? 148 : 128;
  const data = useMemo(() => {
    if (!step.publicStopPoint) return;
    const candidates = transfer && previous?.publicStopPoint ? [previous, step] : [step];
    const stops = candidates.flatMap((s, i): MapStop[] => s.publicStopPoint ? [{
      id: s.id, name: s.stopName, coordinates: s.publicStopPoint, guidance: {
        icon: transfer ? (i === 0 ? 'pin' : 'swap') : 'pin', label: s.stopName, color: atlas.ink,
      },
    }] : []);
    return {stops, ...fitRoute(stops.map(s => s.coordinates), width, height)};
  }, [step, previous, transfer, width, height]);
  if (!data) return null;
  return <View testID="ride-public-stop-map" accessibilityLabel={t('Planned public stops','תחנות ציבוריות במסלול')} style={{ minHeight: height }}>
    <StaticMapPreview center={data.center} zoom={data.zoom} stops={data.stops}
      unavailable={<View style={styles.offline} accessible accessibilityLabel={t('Basemap unavailable', 'מפת הרקע אינה זמינה') + '. ' + data.stops.map(s => s.name).join('. ')}>
        <AppText variant="atlasKicker">{t('Stop reference · Basemap unavailable', 'תחנות במסלול · מפת הרקע אינה זמינה')}</AppText>
        {data.stops.map((s,i) => <AppText key={s.id} numberOfLines={1} variant="atlasFact">
          {data.stops.length > 1 ? String(i + 1) + '   ' : ''}{s.name}
        </AppText>)}
      </View>}/>
  </View>;
});

const styles = StyleSheet.create({ offline: { flex: 1, backgroundColor: atlas.soft, paddingHorizontal: atlas.gutter,
  justifyContent: 'center', gap: atlas.rowGap, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: atlas.rule } });
