import { MapDestination } from '@/features/home/components/map-navigation';
import { TransitSearchScreen } from '@/features/transit';

export default function Route() {
  return <MapDestination>{bottomPadding => <TransitSearchScreen bottomPadding={bottomPadding} />}</MapDestination>;
}
