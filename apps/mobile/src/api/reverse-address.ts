import type {Point} from './map-pins';
import { Platform } from 'react-native';

// Uses the device geocoder only. Web has no system reverse geocoder.
export async function reverseAddress([longitude, latitude]: Point): Promise<string | undefined> {
  if (Platform.OS === 'web') return;
  const api = await import('expo-location');
  if (Platform.OS === 'android' && !(await api.getForegroundPermissionsAsync()).granted) return;
  const [address] = await api.reverseGeocodeAsync({longitude, latitude});
  if (!address) return;
  const street = [address.street, address.streetNumber].filter(Boolean).join(' ');
  return address.formattedAddress?.trim() || (street ? [street, address.city ?? address.subregion].filter(Boolean).join(', ') : undefined);
}
