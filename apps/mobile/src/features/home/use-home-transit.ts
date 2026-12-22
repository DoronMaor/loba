import { useQuery } from '@tanstack/react-query';
import { homeTransit } from '@/api/home-transit';

export function useHomeTransit(inSampleArea: boolean, selectedId?: string) {
  const nearby = useQuery({
    queryKey: ['home-transit', 'nearby', 'sample-area'], enabled: inSampleArea,
    queryFn: () => homeTransit.nearby('sample-area'),
  });
  const selection = inSampleArea && selectedId && nearby.data?.stations.some(s => s.id === selectedId) ? selectedId : undefined;
  const preview = useQuery({
    queryKey: ['home-transit', 'preview', selection], enabled: !!selection,
    queryFn: () => selection ? homeTransit.preview(selection) : Promise.resolve(null),
  });
  // Disabled queries retain cache; never reveal it before a real fix, or during a ride.
  return { nearby: inSampleArea ? nearby.data : undefined, preview: selection ? preview.data : undefined,
    failed: inSampleArea && (nearby.isError || (!!selection && (preview.isError || preview.data === null))),
    retry: () => selection ? preview.refetch() : nearby.refetch() };
}
