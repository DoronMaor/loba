import { useLocalSearchParams } from 'expo-router';
import { TransitDetailFlow } from '@/features/transit/screens/transit-detail-flow';
import type { LineDetailParams } from '@/features/transit/hooks/transit-detail-context';

export default function Route() {
  const params = useLocalSearchParams<LineDetailParams>();
  return <TransitDetailFlow key={params.id} initial={{kind: 'line', params}} />;
}
