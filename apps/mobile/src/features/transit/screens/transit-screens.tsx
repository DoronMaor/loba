import { AtlasAction, AtlasHeading, AtlasNote, atlasCopy as t } from '@/components/ui/fold-atlas';
import { GhostMapDetail } from '@/components/ui/ghost-loader';
import { Screen } from '@/components/ui/screen';
import { ServiceBadge } from '@/components/transit/service-badge';
import { ExpandMapButton } from '../components/map-actions';
import { atlas, colors, typeSize } from '@/theme/index';
import { BackButton } from '@/components/ui/back-button';
import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import { LineMap } from '../components/line-map';
import { LineStops } from '../components/line-stops';

import { transitReader } from '@/services/transit/transit-reader';
import { useQuery } from '@tanstack/react-query';

function Progress({ stop, total }: { stop: number; total: number }) {
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={s.progress}>{Array.from({ length: Math.min(total, 15) }, (_, index) => <View style={[s.tick, index < Math.ceil(stop / total * Math.min(total, 15)) && s.tickActive]} key={index} />)}</View>;
}

export function JourneyScreen() {
  const { id, vehicle: vehicleId } = useLocalSearchParams<{ id: string; vehicle?: string }>();
  const query = useQuery({ queryKey: ['transit','vehicle',id,vehicleId], queryFn: () => transitReader.getVehicleTrip(id, vehicleId!) , enabled: !!vehicleId });
  const line = query.data?.line;
  const [selected, setSelected] = useState<string>();
  const vehicle = query.data?.vehicle;
  const [expanded, setExpanded] = useState(false);
  if (vehicleId && query.isPending) {
    return (
      <Screen backFallback="/search" showBack>
        <GhostMapDetail accessibilityLabel={t('Loading vehicle…', 'הרכב בטעינה…')} />
      </Screen>
    );
  }
  if (vehicleId && query.isError) {
    return (
      <Screen showBack={false} contentStyle={s.page}>
        <BackButton floating={false} />
        <AtlasHeading title={t('Could not load vehicle', 'טעינת הרכב נכשלה')} />
        <AtlasAction secondary label={t('Retry', 'ניסיון חוזר')} onPress={() => { void query.refetch(); }} />
      </Screen>
    );
  }
  if (!query.data || !line || !vehicle) {
    return (
      <Screen showBack={false} contentStyle={s.page}>
        <BackButton floating={false} />
        <AtlasHeading title={t('Vehicle not found', 'הרכב לא נמצא')} />
      </Screen>
    );
  }
  const nextIndex = query.data.nextStopIndex;
  return (
    <Screen showBack={false} contentStyle={s.page}>
      <View style={s.between}><BackButton floating={false} /><ServiceBadge mode={line.mode} line={line.id} /></View>
      <View style={[s.map, expanded && s.expanded]}>
        <LineMap expanded={expanded} line={line} selectedId={selected ?? line.stops[nextIndex]?.id} />
        <ExpandMapButton expanded={expanded} onPress={() => setExpanded(!expanded)} style={s.mapButton} />
      </View>
      <AtlasHeading eyebrow={t('Next stop','התחנה הבאה')} title={vehicle.next} detail={t('Toward ','לכיוון ')+line.to} />
      <AtlasNote>{t('Trip simulation · Observation age at sampling: ','נסיעה בהדמיה · גיל הדיווח בעת הדגימה: ')+vehicle.observationAgeSeconds+t(' s',' שנ׳')}</AtlasNote>
      <Text style={s.secondary}>{t('Vehicle','רכב')} {vehicle.id} · {vehicle.speed} {t('km/h','קמ״ש')} · {nextIndex + 1} {t('of','מתוך')} {query.data.stopCount} {t('stops','תחנות')}</Text>
      <Progress stop={nextIndex + 1} total={query.data.stopCount} />
      <LineStops line={line} stops={line.stops.slice(Math.max(0, nextIndex - 1))}
        selectedId={selected} onSelect={setSelected} next={vehicle.nextStopId} />
    </Screen>
  );
}

const s = StyleSheet.create({
  page: { backgroundColor: atlas.paper, gap: 10 },
  secondary: { color: colors.inkSubtle, fontSize: typeSize.hint },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 7 },
  map: { height: 174, borderRadius: 16, overflow: 'hidden' },
  expanded: { height: 285 },
  mapButton: { position: 'absolute', bottom: 8, end: 8 },
  progress: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 },
  tick: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.controlBorder },
  tickActive: { backgroundColor: colors.inkMuted },
});
