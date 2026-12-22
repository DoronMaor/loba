import type { TransportMode } from './transport-mode';
import { createSavedPlaceStore } from './saved-place-store';
import { savedPlaceStorage } from './saved-place-storage';

import { findPin, makePin, validPoint, type Point } from './map-pins';
import { reverseAddress } from './reverse-address';
import { rehovotStopCoords } from './mock-stop-coordinates';
export interface Place { kind?: 'place' | 'address' | 'station'; mode?: TransportMode; id: string; name: string; detail: string; coordinates?: [number, number] }
export interface Trip { id: string; destination: Place; minutes: number; line: string; origin: string; originPlace?: Place; stops: string[] }

const currentLocation: Readonly<Place> = { id: 'current-location', name: 'Current location', detail: '' };

const catalog: readonly Place[] = [
  { id: 'azrieli', name: 'Rehovot Mall', detail: 'Bilu St. 2, Rehovot' },
  { id: 'sarona', name: 'Weizmann Institute', detail: 'Herzl St. 234, Rehovot' },
  { id: 'savidor', kind: 'station', mode: 'train', name: 'Rehovot Train Station', detail: 'Yitzhak Rabin Blvd., Rehovot' },
  { id: 'dizengoff', name: 'Lev HaMoshava', detail: 'Herzl St. 158, Rehovot' },
  { id: 'rothschild', kind: 'address', name: 'Herzl St.', detail: 'Rehovot Center' },
  { id: 'haarbaa', kind: 'address', name: 'Mada St. 10', detail: 'Science Park, Rehovot' },
];

const places = catalog.map(place => ({...place, coordinates: rehovotStopCoords[place.name]}));
// Legacy sample journey IDs are not available in the place picker.
const sampleDestinations: readonly Place[] = [
  { id: 'home', name: 'Home', detail: 'Sample destination' },
  { id: 'work', name: 'Work', detail: 'Sample destination' },
];
const savedPlaces = createSavedPlaceStore(places, savedPlaceStorage);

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
  getMapPlace(id?: string): Place | undefined { return places.find(place => place.id === id) ?? findPin(id); },
  async resolveMapPoint(point: Point): Promise<Place | undefined> {
    if (!validPoint(point)) return;
    const exact = places.find(place => place.coordinates && Math.abs(point[0]-place.coordinates[0]) < 1e-7 &&
      Math.abs(point[1]-place.coordinates[1]) < 1e-7);
    const address = exact ? (/\d/.test(exact.detail) || /blvd|street|st\./i.test(exact.detail) ? exact.detail : exact.name) : await reverseAddress(point);
    if (!address) return;
    const hits = await mockApi.searchPlaces(address);
    // An identical street name in a distant city is not the pin's address.
    return hits.find(p => p.coordinates && Math.abs(point[0]-p.coordinates[0]) < .0002 &&
      Math.abs(point[1]-p.coordinates[1]) < .0002 && (p.name === address || p.detail === address)) ?? makePin(point, address);
  },
  async searchPlaces(query: string): Promise<Place[]> {
    const filter = query.trim().toLocaleLowerCase();
    return places.filter((place) => [place.name, place.detail].join(' ').toLocaleLowerCase().includes(filter)).map((place) => ({ ...place }));
  },
  async planTrip(destinationId = 'rothschild', endpoints: {
    originId?: string; originCoordinates?: [number, number]; destinationCoordinates?: [number, number];
  } = {}): Promise<Trip> {
    function resolve(id: string, point?: [number, number]): Place {
      const match = id === currentLocation.id ? currentLocation : [...places, ...sampleDestinations].find(place => place.id === id);
      if (!match && findPin(id)) return { ...findPin(id)! };
      if (!match) throw new Error('Unknown place: ' + id);
      return { ...match, ...(point ? { coordinates: point } : {}) };
    }
    const destination = resolve(destinationId, endpoints.destinationCoordinates);
    const originPlace = resolve(endpoints.originId ?? currentLocation.id, endpoints.originCoordinates);
    const stops = [...new Set(['Herzl St.', 'Weizmann Institute', destination.name])];
    return { id: 'demo-' + destination.id, destination: { ...destination }, minutes: 24, line: '51', origin: originPlace.name, originPlace, stops };
  },
};
