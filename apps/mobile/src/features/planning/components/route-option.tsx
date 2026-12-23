import { sameLocalDay } from '@/lib/time/trip-time';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { modeName, routeFare } from '../lib/planning-labels';
import type { PreviewRoute } from '@/services/planning/planning';
import { getConnectionWindow } from '@/lib/time/connection-window';
import { AtlasNote, atlasCopy as t, isolateTransitValue } from '@/components/ui/fold-atlas';
import { ServiceBadge } from '@/components/transit/service-badge';
import { AppText as Text } from '@/components/ui/app-text';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { atlas, colors, radii, spacing, typography } from '@/theme/index';
import { typeSize, typeWeight } from '@/theme/typography';

export function RouteOption({route,baseline,arriveBy,selected,onSelect}: {
  route: PreviewRoute; baseline?:number; arriveBy?:boolean; selected?:boolean; onSelect?:()=>void;
}) {
  const {fontScale,width} = useWindowDimensions();
  const stacked = fontScale > 1.25 || width < 350;
  const overnight = !sameLocalDay(route.departure, route.arrival);
  const services = route.legs.filter(leg=>'line' in leg);
  const first = services[0];
  const serviceTitle = services.map(s=>modeName(s.kind)+' '+s.line).join(' + ');
  const totalWalk = route.legs.reduce((n,leg)=>n+('duration' in leg && (leg.kind==='walk'||leg.kind==='transfer') ? leg.duration : 0),0);
  const transfers = Math.max(0,services.length-1);
  const changes = transfers===0 ? t('No transfers','ללא החלפות') : transfers===1 ? t('1 transfer','החלפה אחת') : t(transfers+' transfers',transfers+' החלפות');
  const diff = baseline===undefined ? 0 : route.minutes-baseline;
  const comparison = diff===0 ? undefined : diff>0 ? t(diff+' min longer',diff+' דק׳ יותר') : t(-diff+' min faster',-diff+' דק׳ פחות');
  const duration = t(route.minutes+' min',route.minutes+' דק׳');
  const boarding = first ? t(modeName(first.kind)+' at '+first.boardAt,modeName(first.kind)+' בשעה '+isolateTransitValue(first.boardAt)) : undefined;
  const access = route.pickupMinutes+route.walkMinutes;
  const margin = route.nextBusMinutes-access;
  const windows = route.legs.flatMap((leg,i)=>leg.kind==='transfer' ? [getConnectionWindow(route,i)] : []);
  const connection = windows.find(w=>w?.bufferMinutes!==undefined && w.bufferMinutes<=0);
  const boardingWarning = !first || !Number.isFinite(margin) || margin>0 ? undefined : margin===0
    ? t('No spare time to reach the first stop.','אין מרווח זמן להגעה לתחנה הראשונה.')
    : t(`Needs ${access} min to reach the stop. The first service leaves before then.`,`נדרשות ${access} דק׳ להגעה לתחנה. הנסיעה יוצאת לפני כן.`);
  const transferWarning = !connection ? undefined : connection.bufferMinutes===0
    ? t('No spare transfer time.','אין מרווח זמן בהחלפה.')
    : t('Not enough time for the transfer.','אין מספיק זמן להחלפה.');
  const recommended = route.recommended && !boardingWarning && !transferWarning;
  const fare=routeFare(route.fare),price=fare.label;
  const arrive=route.arrivalAt+(overnight&&!arriveBy ? t(' +1',' +1') : '');
  const leave=route.departuresAt+(overnight&&arriveBy ? t(' · previous day',' · ביום הקודם') : '');
  const clock=arriveBy?leave:arrive;
  const at=arriveBy?t('LEAVE','יציאה'):t('ARRIVE','הגעה');
  const walk=t(totalWalk+' min walking',totalWalk+' דק׳ הליכה');
  const label=[serviceTitle,recommended && t('Recommended','מומלץ'),t('Arrive ','הגעה ')+arrive,t('Depart ','יציאה ')+leave,duration,changes,walk,price,boarding,comparison,boardingWarning,transferWarning].filter(Boolean).join('. ');
  const content=<>
    <View style={stacked?styles.stack:styles.columns}>
      <View style={stacked?styles.clockStack:styles.clock}>
        <Text variant="atlasKicker">{at}</Text><Text variant="atlasSubhead" style={styles.digits}>{clock}</Text>
        <Text style={styles.detail}>{duration}</Text>
      </View>
      <View style={styles.serviceColumn}>
        {recommended && <View style={styles.recommendedPill}><Text style={styles.recommendedText}>{t('Recommended','מומלץ')}</Text></View>}
        <View style={styles.signs}>{services.map((leg,i)=><ServiceBadge key={leg.legId+':'+i} mode={leg.kind} line={leg.line} decorative={!!onSelect}/>)}</View>
        <Text style={styles.detail}>{changes} · {walk}</Text>
        {!!comparison && <Text style={styles.detail}>{comparison}</Text>}
      </View>
      <View style={stacked?undefined:styles.cost}><Text style={styles.fare}>{fare.amount ?? price}</Text>
        {!!fare.basis && <Text style={styles.detail}>{fare.basis}</Text>}</View>
    </View>
    {!!boarding && <Text style={styles.detail}>{boarding}</Text>}
    {!!boardingWarning && <AtlasNote tone="warning">{boardingWarning}</AtlasNote>}
    {!!transferWarning && <AtlasNote tone="warning">{transferWarning}</AtlasNote>}
  </>;
  return onSelect ? <FeedbackPressable testID={'route-'+route.id} accessibilityRole="button" accessibilityLabel={label}
    accessibilityHint={t('Show the map and itinerary','הצגת המפה ופירוט המסלול')} accessibilityState={{selected}} onPress={onSelect}
    style={[styles.row,selected&&styles.selected]}>{content}</FeedbackPressable>
    : <View style={styles.row}>{content}</View>;
}
const styles=StyleSheet.create({
  row:{borderTopWidth:1,borderColor:atlas.rule,paddingVertical:spacing.md,gap:spacing.xs,backgroundColor:atlas.paper},
  selected:{backgroundColor:atlas.soft,borderStartColor:atlas.ink,borderStartWidth:3,paddingStart:spacing.sm},
  columns:{flexDirection:'row',alignItems:'flex-start',gap:spacing.sm},
  stack:{gap:spacing.sm}, clock:{width:78},clockStack:{flexDirection:'row',alignItems:'baseline',flexWrap:'wrap',gap:spacing.sm},
  digits:{fontVariant:['tabular-nums'],writingDirection:'ltr'},serviceColumn:{flex:1,minWidth:0,gap:spacing.xs},
  recommendedPill:{alignSelf:'flex-start',backgroundColor:colors.accentSoft,borderRadius:radii.pill,paddingHorizontal:spacing.xs+2,paddingVertical:2},
  recommendedText:{color:colors.accent,fontSize:typeSize.eyebrow,fontWeight:typeWeight.bold},
  signs:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:4},cost:{flexShrink:0,alignItems:'flex-end'},
  detail:{...typography.description,color:atlas.muted},fare:{...typography.atlasFact,color:atlas.ink,fontVariant:['tabular-nums']},
});
