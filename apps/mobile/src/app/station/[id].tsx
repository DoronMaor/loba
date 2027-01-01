import { useLocalSearchParams } from 'expo-router';
import { TransitDetailFlow } from '@/features/transit/screens/transit-detail-flow';
import type { StationDetailParams } from '@/features/transit/hooks/transit-detail-context';

export default function Route() {
  const params = useLocalSearchParams<StationDetailParams>();
  return <TransitDetailFlow key={params.id} initial={{kind: 'station', params}} />;
}
