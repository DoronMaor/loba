import { AtlasHeading, AtlasNote, atlasCopy as t } from '@/components/ui/fold-atlas';
import { ServiceBadge } from '@/components/transit/service-badge';
import { typeSize, typeWeight } from '@/theme/typography';
import { ExpandMapButton } from '../components/map-actions';
import { atlas, colors } from '@/theme/index';
import { BackButton } from '@/components/ui/back-button';
import { useState, type ReactNode } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LineMap } from '../components/line-map';
import { LineStops } from '../components/line-stops';

import { transitReader } from '@/services/transit/transit-reader';
import { useQuery } from '@tanstack/react-query';

function Screen({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <ScrollView style={s.screen} contentContainerStyle={[s.page, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 24 }]}>{children}</ScrollView>;
}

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
  if (vehicleId && (query.isPending || query.isError)) return <Screen><BackButton floating={false} /><Text>{query.isError ? t('Could not load vehicle','טעינת הרכב נכשלה') : t('Loading vehicle…','הרכב בטעינה…')}</Text></Screen>;
  if (!query.data || !line || !vehicle) return <Screen><BackButton floating={false} /><Text style={s.heading}>{t('Vehicle not found','הרכב לא נמצא')}</Text></Screen>;
  const nextIndex = query.data.nextStopIndex;
  return <Screen>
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
  </Screen>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: atlas.paper },
  page: { paddingHorizontal: atlas.gutter, width: '100%', maxWidth: 520, alignSelf: 'center', gap: 10 },
  heading: { fontSize: typeSize.title, color: colors.ink, fontWeight: typeWeight.extrabold },
  secondary: { color: colors.inkSubtle, fontSize: typeSize.hint },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 7 },
  map: { height: 174, borderRadius: 16, overflow: 'hidden' },
  expanded: { height: 285 },
  mapButton: { position: 'absolute', bottom: 8, end: 8 },
  progress: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 },
  tick: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.controlBorder },
  tickActive: { backgroundColor: colors.inkMuted },
});
