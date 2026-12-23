import { mockApi } from '../demo/mock-api';
import type { Place } from '@/entities/place';
import type { SavedPlaces, SavedPlaceSlot } from './saved-place-store';
export interface PlacesClient {
  getCurrentLocation(): Place;
  searchPlaces(query: string): Promise<Place[]>;
  getMapPlace(id?: string): Place | undefined;
  resolveMapPoint(point: [number, number]): Promise<Place | undefined>;
  getSavedPlaces(): Promise<SavedPlaces>;
  setSavedPlace(slot: SavedPlaceSlot, id: string): Promise<{ place: Place; persisted: boolean } | undefined>;
}
export const placesClient: PlacesClient = mockApi;
