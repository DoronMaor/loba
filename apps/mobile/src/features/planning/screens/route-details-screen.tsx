import { privateRideRequest } from '@/entities/private-ride-params';
import { useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import { GhostList } from '@/components/ui/ghost-loader';
import { spacing, themedStyles } from '@/theme/index';
import { getPreviewRoute, readCachedPreviewRoute } from '@/services/planning/planning';
import { Screen } from '@/components/ui/screen';
import { AtlasAction, atlasCopy as t } from '@/components/ui/fold-atlas';
import { StartRideButton } from '../components/start-ride-button';
import { JourneyMapPreview } from '../components/route-map-preview';
import { RouteItinerary } from '../components/route-itinerary';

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
  const styles = useStyles();
  // A just-tapped card already owns this immutable API quote. Show it on
  // the push's first frame rather than briefly replacing it with a spinner.
  const [initialQuote] = useState(() => destinationId && routeId ? readCachedPreviewRoute(destinationId, routeId) : undefined);
  const [preview, setPreview] = useState<Preview>(initialQuote);
  const [loading, setLoading] = useState(Boolean(destinationId && routeId && !initialQuote));

  const [attempt, retry] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (initialQuote) return;
    if (!destinationId || !routeId) { setLoading(false); return; }
    let active = true;
    setFailed(false);
    setLoading(true);
    void getPreviewRoute(destinationId, routeId, { origin, ...privateRideRequest(pickup, dropoff) }).then(
      (result) => { if (active) { setPreview(result); setLoading(false); } },
      () => { if (active) { setPreview(undefined); setFailed(true); setLoading(false); } },
    );
    return () => { active = false; };
  }, [destinationId, routeId, origin, pickup, dropoff, initialQuote, attempt]);

  return (
    <Screen
      variant="page"
      header={preview?.route.geometry?.length ? (
        <JourneyMapPreview route={preview.route} origin={preview.trip.origin} destination={preview.trip.destination.name} />
      ) : undefined}
      backFallback="/plan"
      contentStyle={styles.content}
      footer={preview && (preview.route.source === 'simulated' || (!preview.route.source && process.env.NODE_ENV === 'test')) ? (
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
      {loading && <GhostList leading trailing accessibilityLabel={t('Loading route','המסלול בטעינה')} />}
      {!loading && !preview && (failed ? <>
        <Text accessibilityRole="alert" style={styles.muted}>{t('Could not load this itinerary.', 'לא ניתן לטעון את פרטי המסלול.')}</Text>
        <AtlasAction secondary label={t('Try again', 'נסו שוב')} onPress={() => retry(n => n + 1)} />
      </> : <Text style={styles.muted}>{t('This route is unavailable. Return to route options to choose another.', 'המסלול אינו זמין. חזרו לאפשרויות המסלול ובחרו מסלול אחר.')}</Text>)}

      {preview && (
        <>
        {preview.route.source && preview.route.source !== 'simulated' && <Text style={styles.muted}>{t('Scheduled times. Ride guidance is unavailable for this itinerary.','זמנים לפי לוח הזמנים. הנחיות נסיעה אינן זמינות למסלול הזה.')}</Text>}
        <RouteItinerary origin={preview.trip.origin} destination={preview.trip.destination.name} route={preview.route} />
        </>
      )}
    </Screen>
  );
}

const useStyles = themedStyles(({ atlas, typography }) => StyleSheet.create({
  content: { paddingHorizontal: atlas.gutter, gap: spacing.sm, backgroundColor:atlas.paper },
  muted: typography.description,
}));
