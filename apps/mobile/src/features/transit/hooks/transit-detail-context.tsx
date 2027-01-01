import { createContext, useContext, useLayoutEffect, type ComponentProps } from 'react';
import type { LineParams } from '@/services/planning/planning';
import { HomeMap } from '@/features/home/components/home-map';
import type { useTransitSheet } from './use-transit-sheet';

export type LineDetailParams = LineParams & {
  stationId?: string;
  stationSequence?: string;
  fromStopId?: string;
  toStopId?: string;
  boardAt?: string;
  alightAt?: string;
  stopCount?: string;
  direction?: string;
  vehicle?: string;
  source?: string;
};

export type StationDetailParams = { id: string; opposite?: string };
export type DetailMapProps = ComponentProps<typeof HomeMap>;

export const TransitDetailContext = createContext<{
  sheet: ReturnType<typeof useTransitSheet>;
  active: boolean;
  setMap: (props: DetailMapProps) => void;
  back: () => void;
  openLine: (params: LineDetailParams) => void;
  openStation: (params: StationDetailParams) => void;
} | undefined>(undefined);

export const useTransitDetail = () => useContext(TransitDetailContext);

export function DetailHomeMap(props: DetailMapProps) {
  const detail = useTransitDetail();
  const setMap = detail?.setMap;
  useLayoutEffect(() => {
    if (detail?.active) setMap?.(props);
  }, [detail?.active, props, setMap]);
  if (detail) return null;
  return <HomeMap {...props} />;
}
