import { atlasCopy as t } from './interface-locale';
import { transportLabels, type TransportMode } from '@/services/transit/transport-mode';

const modeNames: Record<TransportMode,string> = {bus:'אוטובוס', train:'רכבת', lightRail:'רכבת קלה'};
// Only interface copy is translated; the operator's actual headsign and IDs are not rewritten.
export const modeName = (mode: TransportMode, hebrew?: boolean) => t(transportLabels[mode], modeNames[mode], hebrew);
