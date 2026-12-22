import { transportLabels, type TransportMode } from '@/api/transport-mode';
import type { RouteFare } from '@/api/planning';
import type { SavedPlaceSlot } from '@/api/saved-place-store';
import { clock, dayLabel, type TripTime } from '@/api/trip-time';
import { atlasCopy as t, isolateTransitValue } from '@/components/fold-atlas';

export const savedLabel = (slot:SavedPlaceSlot) => slot==='home' ? t('Home','בית') : t('Work','עבודה');
export const fieldLabel = (field:'origin'|'destination') => field==='origin' ? t('starting point','נקודת מוצא') : t('destination','יעד');
export const transitDay = (at:number,now?:number) => {
  const name=dayLabel(at,now);
  return t(name,name==='Today' ? 'היום' : name==='Tomorrow' ? 'מחר' : new Date(at).toLocaleDateString('he-IL',{day:'numeric',month:'short'}));
};
export const scheduleLabel = (schedule?:TripTime) => !schedule ? t('Leave now','יציאה עכשיו') :
  (schedule.mode==='depart' ? t('Depart at','יציאה בשעה') : t('Arrive by','הגעה עד'))+' '+
  t(clock(schedule.at),isolateTransitValue(clock(schedule.at)))+' · '+transitDay(schedule.at);

const shekels = new Intl.NumberFormat(undefined, {
  style: 'currency', currency: 'ILS', currencyDisplay: 'narrowSymbol',
  minimumFractionDigits: 0, maximumFractionDigits: 2,
});

const modeHe = {bus:'אוטובוס',train:'רכבת',lightRail:'רכבת קלה'} as const;
export const modeName = (mode: TransportMode) => t(transportLabels[mode],modeHe[mode]);
export function routeFare(fare:RouteFare | null | undefined) {
  if (!fare || fare.currency!=='ILS' || !Number.isSafeInteger(fare.amountMinor) || fare.amountMinor<0 ||
      !['sample','estimate','quoted'].includes(fare.basis)) {
    const label=t('Fare unavailable','מחיר לא זמין');
    return {label,amount:undefined,basis:undefined};
  }
  const amount=shekels.format(fare.amountMinor/100);
  const basis= fare.basis==='sample' ? t('Sample fare','מחיר לדוגמה') : fare.basis==='estimate' ? t('Est. fare','מחיר משוער') : undefined;
  return {amount,basis,label:basis ? basis+' '+t(amount,isolateTransitValue(amount)) : amount};
}
export const routeFareLabel=(fare:RouteFare|null|undefined) => routeFare(fare).label;
