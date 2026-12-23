import { modeName } from '@/i18n/transport-copy';
import { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { AtlasAction, AtlasFact, AtlasHeading, AtlasNote, AtlasRule, atlasCopy as t, isolateTransitValue as iso } from '@/components/ui/fold-atlas';
import { ServiceBadge } from '@/components/transit/service-badge';
import type { JourneyStep } from '@/services/journey/journey';
import type { PreviewRoute } from '@/services/planning/planning';
import { getConnectionWindow, isTransitLeg, type TransitLeg } from '@/lib/time/connection-window';
import { atlas } from '@/theme/index';

function service(leg: TransitLeg) {
  const mode = modeName(leg.kind).toLowerCase();
  return mode + ' ' + iso(leg.line);
}
function BoardingDirection({ leg, changed = false }: { leg: TransitLeg; changed?: boolean }) {
  const sign = !changed && 'headsign' in leg && typeof leg.headsign === 'string' ? leg.headsign.trim() : '';
  return <AtlasNote>{sign ? t('Look for this destination: ', 'היעד שצריך לחפש בשלט: ') + sign
    : t('The signed destination is not supplied. Check the direction on the vehicle before boarding.', 'יעד השילוט אינו זמין. בדקו את הכיוון על הרכב לפני העלייה.')}</AtlasNote>;
}
export function bufferLabel(buffer?: number) {
  if (buffer === undefined) return t('Connection margin unknown. Check the station board.', 'זמן ההחלפה לא ידוע. כדאי לבדוק בלוח התחנה.');
  if (buffer === 0) return t('No spare time. The planned walk uses the whole connection.', 'אין מרווח זמן. ההליכה המתוכננת מנצלת את כל זמן ההחלפה.');
  if (buffer < 0) return t('The scheduled walk exceeds the connection time. Check later departures.', 'זמן ההליכה ארוך מזמן ההחלפה. כדאי לבדוק יציאות מאוחרות יותר.');
  return t(`${buffer} min spare on the timetable. Not a guaranteed connection.`, `${buffer} דק׳ מרווח לפי לוח הזמנים. ההחלפה אינה מובטחת.`);
}

/** Read the selected leg by identity, never search the catalog for a similarly numbered line. */
function ConnectionHelp({ stop }: { stop: string }) {
  const [open, setOpen] = useState(false);
  return <>
    <AtlasAction secondary label={open ? t('Hide connection help','הסתרת עזרה בהחלפה') : t('Missed the connection?','פספסתם את ההחלפה?')} onPress={() => setOpen(!open)}/>
    {open && <AtlasNote>{t('Check the departure board at ', 'בדקו את לוח היציאות ב') + stop +
      t('. No later service is confirmed in this plan. You can review the map without ending your ride.', '. אין בתכנון הזה אישור לנסיעה מאוחרת יותר. אפשר לבדוק את המפה בלי לסיים את הנסיעה.')}</AtlasNote>}
  </>;
}
export function FoldRideNote({ route, step, next, busLine }: { route: PreviewRoute; step: JourneyStep; next?: JourneyStep; busLine?: string }) {
  const index = step.routeLegIndex;
  const leg = index === undefined ? undefined : route.legs[index];
  const transfer = index === undefined ? undefined : getConnectionWindow(route, index);
  if (step.kind === 'transfer' && transfer) {
    const { previous, next: onward, walkMinutes, bufferMinutes } = transfer;
    return <>
      <AtlasHeading eyebrow={t('Field note / Transfer', 'הנחיה / החלפה')} title={t('Change at ', 'החלפה ב') + previous.to}/>
      <AtlasFact label={t('Leave at', 'תחנת ירידה')} value={previous.to} detail={t('Scheduled', 'לפי הלו״ז')+' · '+iso(previous.alightAt)}/>
      <AtlasFact label={t('Walk to', 'הליכה אל')} value={onward.from} detail={Number.isFinite(walkMinutes) ? t(`${walkMinutes} min on foot`, `${walkMinutes} דק׳ הליכה`) : undefined}/>
      <AtlasRule/>
      <View style={styles.badge}><ServiceBadge mode={onward.kind} line={onward.line} variant="heading"/></View>
      <BoardingDirection leg={onward}/>
      <AtlasFact label={t('Scheduled departure', 'יציאה מתוכננת')} value={iso(onward.boardAt)}/>
      <AtlasNote tone={bufferMinutes === undefined || bufferMinutes <= 0 ? 'warning' : 'neutral'}>{bufferLabel(bufferMinutes)}</AtlasNote>
      <ConnectionHelp key={step.id} stop={onward.from}/>
    </>;
  }
  if (isTransitLeg(leg) && (step.kind === 'bus' || step.kind === 'train' || step.kind === 'lightRail')) {
    const boarding = step.action === 'Wait here', exiting = step.action === 'Get off next';
    const changed = leg.kind === 'bus' && !!busLine && busLine !== leg.line;
    const display = changed ? { ...leg, line: busLine! } : leg;
    return <>
      <AtlasHeading eyebrow={boarding ? t('Field note / Boarding','הנחיה / עלייה') : exiting ? t('Field note / Exit','הנחיה / ירידה') : t('Field note / On board','הנחיה / בנסיעה')}
        title={boarding ? t('Find ', 'חפשו ') + service(display) : leg.to}
        detail={exiting ? t('Check the stop sign', 'בדקו את שלט התחנה') : !boarding ? t('Your planned exit', 'תחנת הירידה המתוכננת') : undefined}/>
      <View style={styles.badge}><ServiceBadge mode={leg.kind} line={display.line} variant="heading"/></View>
      {changed && <AtlasNote tone="warning">{t('The sample service changed. The stops and times below are the original plan; confirm them on the vehicle.', 'הקו בדוגמה השתנה. התחנות והשעות הן מהתכנון המקורי; בדקו אותן ברכב.')}</AtlasNote>}
      {boarding && <>
        <BoardingDirection leg={leg} changed={changed}/>
        <AtlasFact label={t('Board at','תחנת עלייה')} value={leg.from}/>
        <AtlasFact label={t('Scheduled departure','יציאה מתוכננת')} value={iso(leg.boardAt)}/>
      </>}
      {!boarding && <><AtlasFact label={t('Scheduled alighting', 'ירידה מתוכננת')} value={iso(leg.alightAt)}/>
        <AtlasNote>{t('A timetable cannot confirm your position. Match the stop sign before getting off.', 'לוח הזמנים לא מאשר את המיקום שלכם. בדקו את שלט התחנה לפני הירידה.')}</AtlasNote></>}
    </>;
  }
  const isPrivate = step.kind === 'private';
  return <>
    <AtlasHeading eyebrow={t('Field note / Journey','הנחיה / נסיעה')} title={isPrivate ? t('Meet your private ride','נקודת המפגש עם ההסעה') : step.kind === 'walk' ? t('Walk to ', 'הליכה אל ') + step.stopName : step.title}/>
    {isPrivate && <AtlasFact label={t('Meeting place','מקום מפגש')} value={step.stopName}/>}
    <AtlasFact label={t('Planned duration','משך מתוכנן')} value={t(`${step.minutes} min`, `${step.minutes} דק׳`)}/>
    {step.kind === 'walk' && next?.kind === 'arrived' && <AtlasFact label={t('Destination','יעד')} value={next.stopName}/>}
  </>;
}
const styles = StyleSheet.create({ badge: {alignSelf: 'flex-start', gap: atlas.rowGap} });
