import { AtlasHeading, AtlasNote, atlasCopy as t } from '@/components/fold-atlas';
import { ServiceBadge } from '@/components/service-badge';
import { typeSize, typeWeight } from '@/theme/typography';
import { ExpandMapButton } from './map-actions';
import { atlas, colors } from '@/theme';
import { BackButton } from '@/components/back-button';
import { useState, type ReactNode } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useWindowDimensions, ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LineMap } from './line-map';
import { LineStops } from './line-stops';

import type { TransitDeparture } from '@/api/transit';
import { transitReader } from '@/api/transit-reader';
import { useQuery } from '@tanstack/react-query';

function Screen({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <ScrollView style={s.screen} contentContainerStyle={[s.page, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 24 }]}>{children}</ScrollView>;
}

export function Timetable({ rows }: { rows: readonly TransitDeparture[] }) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = width / Math.max(1,fontScale) < 380;
  const headings = [t('Line','קו'),t('Scheduled','מתוכנן'),t('Expected','צפוי'),t('Status','מצב')];
  return <View style={s.section}>
    {!stacked && <View style={s.between}>{headings.map(label => <Text key={label} style={[s.column,s.caption]}>{label}</Text>)}</View>}
    {rows.map((row,index) => <View key={row.line+':'+row.time+':'+index} accessible
      accessibilityLabel={[row.line,headings[1]+' '+row.time,headings[2]+' '+row.expected,row.status,t('Simulated','הדמיה')].join(', ')}
      style={[s.between,s.schedule,stacked && s.stack]}>
      {[row.line,row.time,row.expected,row.status].map((value,i) => <Text key={i}
        style={[!stacked && s.column,i === 0 || i === 2 ? s.title : s.secondary]}>
        {stacked ? headings[i]+' · ' : ''}{value}</Text>)}
    </View>)}
  </View>;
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
  section: { gap: 10 },
  heading: { fontSize: typeSize.title, color: colors.ink, fontWeight: typeWeight.extrabold },
  title: { color: colors.ink, fontSize: typeSize.body, fontWeight: typeWeight.bold },
  caption: { color: colors.inkSubtle, fontSize: typeSize.tiny },
  secondary: { color: colors.inkSubtle, fontSize: typeSize.hint },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 7 },
  map: { height: 174, borderRadius: 16, overflow: 'hidden' },
  expanded: { height: 285 },
  mapButton: { position: 'absolute', bottom: 8, end: 8 },
  schedule: { paddingVertical: 10, borderBottomWidth:StyleSheet.hairlineWidth, borderColor:atlas.rule },
  stack: {flexDirection:'column',alignItems:'flex-start'}, column:{flex:1,minWidth:0},
  progress: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 },
  tick: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.controlBorder },
  tickActive: { backgroundColor: colors.inkMuted },
});
