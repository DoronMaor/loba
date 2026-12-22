import { atlasCopy as t } from '@/components/fold-atlas';
import { transportLabels, type TransportMode } from '@/api/transport-mode';

const modeNames: Record<TransportMode,string> = {bus:'אוטובוס', train:'רכבת', lightRail:'רכבת קלה'};
// Only interface copy is translated; the operator's actual headsign and IDs are not rewritten.
export const modeName = (mode: TransportMode) => t(transportLabels[mode],modeNames[mode]);
