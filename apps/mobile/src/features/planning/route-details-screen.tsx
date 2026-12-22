import { useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { colors, spacing, typography } from '@/theme';
import { getPreviewRoute } from '@/api/planning';
import { Screen } from '@/components/screen';
import { StartRideButton } from './start-ride-button';
import { RouteItinerary } from './route-itinerary';

type Preview = Awaited<ReturnType<typeof getPreviewRoute>>;

export function RouteDetailsScreen() {
  const { destinationId, routeId, origin, pickup, dropoff } = useLocalSearchParams<{ destinationId?: string; routeId?: string; origin?: string; pickup?: string; dropoff?: string }>();
  const [preview, setPreview] = useState<Preview>();
  const [loading, setLoading] = useState(Boolean(destinationId && routeId));

  useEffect(() => {
    if (!destinationId || !routeId) { setLoading(false); return; }
    let active = true;
    setLoading(true);
    void getPreviewRoute(destinationId, routeId, { origin, pickupMinutes: Number(pickup) || 0, dropoff: dropoff === '1' }).then(
      (result) => { if (active) { setPreview(result); setLoading(false); } },
      () => { if (active) { setPreview(undefined); setLoading(false); } },
    );
    return () => { active = false; };
  }, [destinationId, routeId, origin, pickup, dropoff]);

  return (
    <Screen
      variant="floating"
      backFallback="/plan"
      contentStyle={styles.content}
      footer={preview ? (
        <StartRideButton params={{
          destinationId: preview.trip.destination.id,
          routeId: preview.route.id,
          schedule: { mode: 'depart', at: preview.route.departure },
          origin: preview.trip.origin,
          pickup,
          dropoff,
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
  content: { paddingHorizontal: spacing.md, gap: spacing.sm },
  muted: typography.description,
});
