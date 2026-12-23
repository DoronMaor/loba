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
  if (step.action === 'Wait here') return t('Board ', 'עלייה לקו ') + (line ? isolateTransitValue(line) + ' · ' : '') + dest;
  if (step.action === 'Get off next') return t('Check the stop sign · ', 'בדקו את שלט התחנה · ') + dest;
  return t('Planned exit · ', 'תחנת ירידה מתוכננת · ') + dest;
}
