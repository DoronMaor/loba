import { createSavedPlaceStore } from './saved-place-store';
import { savedPlaceStorage } from './saved-place-storage';

export interface Place { id: string; name: string; detail: string }
export interface Trip { id: string; destination: Place; minutes: number; line: string; origin: string; stops: string[] }

const currentLocation: Readonly<Place> = { id: 'current-location', name: 'Current location', detail: '' };

const places: readonly Place[] = [
  { id: 'azrieli', name: 'Rehovot Mall', detail: 'Bilu St. 2, Rehovot' },
  { id: 'sarona', name: 'Weizmann Institute', detail: 'Herzl St. 234, Rehovot' },
  { id: 'savidor', name: 'Rehovot Train Station', detail: 'Yitzhak Rabin Blvd., Rehovot' },
  { id: 'dizengoff', name: 'Lev HaMoshava', detail: 'Herzl St. 158, Rehovot' },
  { id: 'rothschild', name: 'Herzl St.', detail: 'Rehovot Center' },
  { id: 'haarbaa', name: 'Mada St. 10', detail: 'Science Park, Rehovot' },
];

// Legacy sample journey IDs are not available in the place picker.
const sampleDestinations: readonly Place[] = [
  { id: 'home', name: 'Home', detail: 'Sample destination' },
  { id: 'work', name: 'Work', detail: 'Sample destination' },
];
const savedPlaces = createSavedPlaceStore(places, savedPlaceStorage);

let learning = false;
const completed: Trip[] = [];

function copyTrip(trip: Trip): Trip {
  return { ...trip, destination: { ...trip.destination }, stops: [...trip.stops] };
}

export const mockApi = {
  getCurrentLocation(): Place {
    return { ...currentLocation };
  },
  getHomeMap() {
    return [
      { id: 'jabotinsky', name: 'Herzl St.', x: '34%', y: '25%', coordinates: [34.8113, 31.8948] as [number, number] },
      { id: 'central', name: 'Weizmann Institute', x: '76%', y: '31%', coordinates: [34.8105, 31.9075] as [number, number] },
      { id: 'azrieli', name: 'Rehovot Mall', x: '18%', y: '46%', coordinates: [34.8085, 31.8915] as [number, number] },
      { id: 'rothschild', name: 'Science Park', x: '82%', y: '51%', coordinates: [34.8095, 31.9125] as [number, number] },
      { id: 'geha', name: 'Bilu Junction', x: '36%', y: '66%', coordinates: [34.8185, 31.8695] as [number, number] },
    ] as const;
  },
  getSavedPlaces: savedPlaces.get,
  setSavedPlace: savedPlaces.set,
  async getSelectableMapPlaces(): Promise<Place[]> {
    return [...places]
      .sort((left, right) => Number(right.id === 'haarbaa') - Number(left.id === 'haarbaa'))
      .map((place) => ({ ...place }));
  },
  async searchPlaces(query: string): Promise<Place[]> {
    const filter = query.trim().toLocaleLowerCase();
    return places.filter((place) => [place.name, place.detail].join(' ').toLocaleLowerCase().includes(filter)).map((place) => ({ ...place }));
  },
  async planTrip(destinationId = 'rothschild'): Promise<Trip> {
    const destination = destinationId === currentLocation.id ? currentLocation : [...places, ...sampleDestinations].find((place) => place.id === destinationId) ?? places[4];
    const stops = [...new Set(['Herzl St.', 'Weizmann Institute', destination.name])];
    return { id: 'demo-' + destination.id, destination: { ...destination }, minutes: 24, line: '51', origin: currentLocation.name, stops };
  },
  async getProfile() {
    return { favoriteLines: ['51', '66', '82'], savedStations: 4, walkingPace: 4.8, learning };
  },
  async setLearning(enabled: boolean): Promise<void> {
    learning = enabled;
  },
  async completeTrip(trip: Trip): Promise<void> {
    const sequence = completed.length + 1;
    completed.unshift(copyTrip({ ...trip, id: trip.id + '-' + sequence }));
  },
  async getRideHistory(): Promise<Trip[]> {
    return completed.map(copyTrip);
  },
};
