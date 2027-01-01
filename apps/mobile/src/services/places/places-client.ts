import { backendClient, type SearchPoint } from '../api/backend-client';
import { mockApi } from '../demo/mock-api';
import { makePin, validPoint } from '@/lib/geo/map-pins';
import { reverseAddress } from '@/lib/geo/reverse-address';
import type { Place } from '@/entities/place';
import type { SavedPlaces, SavedPlaceSlot } from './saved-place-store';
export interface PlacesClient {
  getCurrentLocation(): Place;
  searchPlaces(query: string, near?: SearchPoint, signal?: AbortSignal): Promise<Place[]>;
  getMapPlace(id?: string): Place | undefined;
  resolveMapPoint(point: [number, number]): Promise<Place | undefined>;
  getSavedPlaces(): Promise<SavedPlaces>;
  setSavedPlace(slot: SavedPlaceSlot, id: string): Promise<{ place: Place; persisted: boolean } | undefined>;
}
export const placesClient: PlacesClient = {
  getCurrentLocation: mockApi.getCurrentLocation,
  getMapPlace: mockApi.getMapPlace,
  async resolveMapPoint(point) {
    if (process.env.NODE_ENV === 'test' && !process.env.EXPO_PUBLIC_LOBA_API_URL) return mockApi.resolveMapPoint(point);
    if (!validPoint(point)) return;
    const address = await reverseAddress(point);
    return address ? makePin(point, address) : undefined;
  },
  getSavedPlaces: () => mockApi.getSavedPlaces(),
  setSavedPlace: (slot, id) => mockApi.setSavedPlace(slot, id),
  async searchPlaces(query, near, signal) {
    const trimmed = query.trim();
    if (process.env.NODE_ENV === 'test' && !process.env.EXPO_PUBLIC_LOBA_API_URL) return mockApi.searchPlaces(query);
    if (!trimmed) return [];
    const remote = await backendClient.searchPlaces(trimmed, 20, signal, near);
    if (!remote) throw new Error('Place search unavailable');
    return remote.map((item): Place => {
      const place: Place = {id: item.id, name: item.name, detail: item.detail, kind: 'station',
        mode: item.mode === 'rail' ? 'train' : item.mode === 'light_rail' ? 'lightRail' : 'bus',
        coordinates: [item.lon, item.lat]};
      mockApi.rememberPlace(place);
      return place;
    });
  },
};
