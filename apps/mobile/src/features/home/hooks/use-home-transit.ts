import {useEffect} from 'react';
import {runWhileForeground} from '@/lib/lifecycle/foreground-work';
import { useQuery } from '@tanstack/react-query';
import { homeTransit } from '@/features/home/api/home-transit';

export function useHomeTransit(inSampleArea: boolean, selectedId?: string) {
  const nearby = useQuery({
    queryKey: ['home-transit', 'nearby', 'sample-area'], enabled: inSampleArea,
    staleTime:q=>Math.max(0,(q.state.data?.expiresAt ?? 0)-q.state.dataUpdatedAt),
    queryFn: () => homeTransit.nearby('sample-area'),
  });
  const expiry=nearby.data?.expiresAt;
  const refresh=nearby.refetch;
  useEffect(()=>{
    if(!inSampleArea || !expiry)return;
    return runWhileForeground(()=>{
      const timer=setTimeout(()=>{void refresh();},Math.max(0,expiry-Date.now()));
      return ()=>clearTimeout(timer);
    });
  },[inSampleArea,expiry,refresh]);
  const eligible=inSampleArea && !!expiry && Date.now()<expiry;
  const selection = eligible && selectedId && nearby.data?.stations.some(s => s.id === selectedId) ? selectedId : undefined;
  const preview = useQuery({
    queryKey: ['home-transit', 'preview', selection], enabled: !!selection,
    queryFn: () => selection ? homeTransit.preview(selection) : Promise.resolve(null),
  });
  const staticPreview=selection ? homeTransit.cachedPreview(selection) : undefined;
  const selected=staticPreview ? (preview.data && !preview.isError ? {...staticPreview,...preview.data}
    : {...staticPreview,boardState:preview.isError || preview.data===null ? 'unavailable' as const : 'loading' as const}) : preview.data;
  // Disabled queries retain cache; never reveal it before a real fix, or during a ride.
  return { nearby: eligible ? nearby.data : undefined, preview: selection ? selected : undefined,
    failed: inSampleArea && (nearby.isError || (!!selection && (preview.isError || preview.data === null))),
    retry: () => selection ? preview.refetch() : nearby.refetch() };
}
