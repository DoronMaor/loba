import { atlasCopy as t } from './interface-locale';
import { transportLabels, type TransportMode } from '@/services/transit/transport-mode';

const modeNames: Record<TransportMode,string> = {bus:'אוטובוס', train:'רכבת', lightRail:'רכבת קלה'};
// Only interface copy is translated; the operator's actual headsign and IDs are not rewritten.
export const modeName = (mode: TransportMode, hebrew?: boolean) => t(transportLabels[mode], modeNames[mode], hebrew);

export function walkingInstruction(label: string) {
  const walk = /^(Walk|Transfer|Private ride|Private ride to transit|Private ride from transit) · (\d+) min(?: · (\d+) m)?$/.exec(label);
  if (walk) {
    const [, action, minutes, meters] = walk;
    const title = action === 'Walk' ? 'הליכה' : action === 'Transfer' ? 'החלפה'
      : action === 'Private ride to transit' ? 'הסעה לתחנה'
      : action === 'Private ride from transit' ? 'הסעה מהתחנה' : 'הסעה פרטית';
    const duration = `${title} · ${minutes} דק׳`;
    return t(label, meters ? `${duration} · ${meters} מ׳` : duration);
  }
  const transfer = /^(\d+) min transfer · Walk to platform$/.exec(label);
  return transfer ? t(label, `החלפה · ${transfer[1]} דק׳ · הליכה לרציף`) : label;
}
