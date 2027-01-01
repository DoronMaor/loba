import { walkingInstruction } from '@/i18n/transport-copy';
import type { JourneyStep } from '@/services/journey/journey';
import { atlasCopy, isolateTransitValue } from '@/components/ui/fold-atlas';

/** Locale-aware instructions around untouched provider place names / service IDs. */
export function foldStepLabel(step: JourneyStep, busLine?: string, hebrew?: boolean) {
  const t = (en: string, he: string) => atlasCopy(en, he, hebrew);
  const line = step.kind === 'bus' ? busLine ?? step.line : step.line;
  const dest = step.stopName;
  if (step.kind === 'transfer') return t('Walk to ', 'הליכה אל ') + dest;
  if (step.kind === 'walk') return t('Walk to ', 'הליכה אל ') + dest;
  if (step.kind === 'private') return t('Private ride · ', 'הסעה פרטית · ') + dest;
  if (step.kind === 'arrived') return t('Planned arrival · ', 'הגעה מתוכננת · ') + dest;
  if (step.action === 'Wait here') {
    const toward = step.headsign && line === step.line ? t(' toward ', ' לכיוון ') + step.headsign : '';
    return t('Board ', 'עלייה לקו ') + (line ? isolateTransitValue(line) + toward + ' · ' : '') + dest;
  }
  if (step.action === 'Get off next') return t('Check the stop sign · ', 'בדקו את שלט התחנה · ') + dest;
  return t('Planned exit · ', 'תחנת ירידה מתוכננת · ') + dest;
}

export function foldStepDetail(step: JourneyStep) {
  if (step.kind === 'arrived' && step.alightAt) {
    return atlasCopy(step.detail, 'הגעה מתוכננת בשעה ' + isolateTransitValue(step.alightAt));
  }
  if (step.boardAt) return atlasCopy(step.detail, 'יציאה בשעה ' + isolateTransitValue(step.boardAt));
  if (step.line && step.alightAt && step.action === 'Enjoy the ride') {
    const count = step.stops == null ? '' : step.stops === 1 ? 'תחנה אחת' : step.stops + ' תחנות';
    return atlasCopy(step.detail, [count, step.minutes + ' דק׳', 'הגעה מתוכננת בשעה ' + isolateTransitValue(step.alightAt)].filter(Boolean).join(' · '));
  }
  return walkingInstruction(step.detail);
}
