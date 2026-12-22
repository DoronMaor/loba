import { mockApi } from './index';
import type { Place } from './index';
import type { SavedPlaces, SavedPlaceSlot } from './saved-place-store';
export interface PlacesClient {
  getCurrentLocation(): Place;
  searchPlaces(query: string): Promise<Place[]>;
  getSelectableMapPlaces(): Promise<Place[]>;
  getSavedPlaces(): Promise<SavedPlaces>;
  setSavedPlace(slot: SavedPlaceSlot, id: string): Promise<Place | undefined>;
}
export const placesClient: PlacesClient = mockApi;
