import { MapDestination } from '@/features/home/map-navigation';
import { TransitSearchScreen } from '@/features/transit/transit-search-screen';

export default function Route() {
  return <MapDestination><TransitSearchScreen /></MapDestination>;
}
