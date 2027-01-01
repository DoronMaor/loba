import { MapDestination } from '@/features/home/components/map-navigation';
import { ProfileScreen } from '@/features/profile';

export default function Route() {
  return <MapDestination>{bottomPadding => <ProfileScreen bottomPadding={bottomPadding} />}</MapDestination>;
}
