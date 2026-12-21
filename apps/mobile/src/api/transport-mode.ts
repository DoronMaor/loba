import { colors } from '@/theme';

export type TransportMode = 'bus' | 'train' | 'lightRail';

export const transportColors = {
  bus: colors.bus, train: colors.train, lightRail: colors.rail,
} satisfies Record<TransportMode, string>;

export const transportLabels: Record<TransportMode, string> = {
  bus: 'Bus', train: 'Train', lightRail: 'Light rail',
};

export const modeSearchTerms: Record<TransportMode, string> = {
  bus: 'bus buses אוטובוס אוטובוסים',
  train: 'train trains israel railways רכבת ישראל',
  lightRail: 'light rail tram lrt רכבת קלה',
};

export function isRail(kind: string): kind is 'train' | 'lightRail' {
  return kind === 'train' || kind === 'lightRail';
}
