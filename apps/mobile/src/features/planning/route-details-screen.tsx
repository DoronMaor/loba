import { useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { atlas, colors, spacing, typography } from '@/theme';
import { getPreviewRoute, readCachedPreviewRoute } from '@/api/planning';
import { Screen } from '@/components/screen';
import { atlasCopy as t } from '@/components/fold-atlas';
import { StartRideButton } from './start-ride-button';
import { RouteItinerary } from './route-itinerary';

type Preview = Awaited<ReturnType<typeof getPreviewRoute>>;

export function RouteDetailsScreen() {
  const raw = useLocalSearchParams();
  const keys = ['destinationId', 'routeId', 'origin', 'pickup', 'dropoff'] as const;
  const invalid = keys.some(key => Array.isArray(raw[key])) ||
    ![raw.destinationId, raw.routeId].every(id => typeof id === 'string' && id.trim()) ||
    (raw.pickup != null && raw.pickup !== '' && !/^(0|5|10|15|20|25|30|35)$/.test(String(raw.pickup))) ||
    (raw.dropoff != null && !['','0','1'].includes(String(raw.dropoff)));
  const params = Object.fromEntries(keys.map(key => [key, !invalid && typeof raw[key] === 'string' ? raw[key] : undefined]));
  // A different URL owns a different quote; discard the old CTA before its first render.
  return <RouteDetails key={JSON.stringify(params)} {...params} />;
}
function RouteDetails({destinationId,routeId,origin,pickup,dropoff}: {
  destinationId?:string; routeId?:string; origin?:string; pickup?:string; dropoff?:string;
}) {
  // A just-tapped card already owns this immutable API quote. Show it on
  // the push's first frame rather than briefly replacing it with a spinner.
  const [initialQuote] = useState(() => destinationId && routeId ? readCachedPreviewRoute(destinationId, routeId) : undefined);
  const [preview, setPreview] = useState<Preview>(initialQuote);
  const [loading, setLoading] = useState(Boolean(destinationId && routeId && !initialQuote));

  useEffect(() => {
    if (initialQuote) return;
    if (!destinationId || !routeId) { setLoading(false); return; }
    let active = true;
    setLoading(true);
    void getPreviewRoute(destinationId, routeId, { origin, pickupMinutes: Number(pickup) || 0, dropoff: dropoff === '1' }).then(
      (result) => { if (active) { setPreview(result); setLoading(false); } },
      () => { if (active) { setPreview(undefined); setLoading(false); } },
    );
    return () => { active = false; };
  }, [destinationId, routeId, origin, pickup, dropoff, initialQuote]);

  return (
    <Screen
      variant="page"
      header={preview ? <Text style={[styles.muted,{flexShrink:1}]}>{t('Sample itinerary · Simulated times','מסלול לדוגמה · זמנים בהדמיה')}</Text> : undefined}
      backFallback="/plan"
      contentStyle={styles.content}
      footer={preview ? (
        <StartRideButton params={{
          destinationId: preview.trip.destination.id,
          routeId: preview.route.id,
          schedule: { mode: 'depart', at: preview.route.departure },
          origin: preview.trip.origin,
          pickup: String(preview.route.pickupMinutes || 0),
          dropoff: preview.route.dropoffMinutes ? '1' : '0',
        }} />
      ) : undefined}
    >
      {loading && <ActivityIndicator color={colors.ink} />}
      {!loading && !preview && <Text style={styles.muted}>This route is unavailable. Return to route options to choose another.</Text>}

      {preview && (
        <RouteItinerary origin={preview.trip.origin} destination={preview.trip.destination.name} route={preview.route} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: atlas.gutter, gap: spacing.sm, backgroundColor:atlas.paper },
  muted: typography.description,
});
