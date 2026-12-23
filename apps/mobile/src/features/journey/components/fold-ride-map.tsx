import { memo, useMemo } from 'react';
import { View } from 'react-native';
import type { JourneyStep } from '@/services/journey/journey';
import { atlas } from '@/theme/index';
import { HomeMap } from '@/features/home/components/home-map';
import type { MapStop } from '@/features/home/lib/open-free-map-config';
import { atlasCopy as t } from '@/components/ui/fold-atlas';
import { fitRoute } from '../lib/ride-guidance';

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
  return <View testID="ride-public-stop-map" accessibilityLabel={t('Planned public stops','תחנות ציבוריות במסלול')} style={{ height }}>
    <HomeMap interactive={false} center={data.center} zoom={data.zoom} stops={data.stops} />
  </View>;
});
