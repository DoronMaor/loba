import { stationCatalog, transitApi } from '@/services/transit/transit';
import { stationCacheStorage } from '@/services/transit/station-cache-storage';
import type { CatalogStation, RegionCatalog } from '@/services/transit/station-catalog-cache';

// Synthetic stop patterns for the sample schedules, kept out of the app bundle.
const stations: CatalogStation[] = [
  { coordinates: [34.8878, 32.0924], id: 'central', name: 'Central Station', detail: 'Origin terminal', minutes: 0, number: '31840', mode: 'bus', lineIds: ['51', '66', '82'] },
  { coordinates: [34.8811, 32.0894], id: 'rothschild', name: 'Pinsker / Rothschild', detail: '0.8 km · 3 min', minutes: 2, number: '31842', mode: 'bus', lineIds: ['51', '66', '82'] },
  { coordinates: [34.8762, 32.0921], id: 'jabotinsky', name: 'Jabotinsky / Rothschild', detail: '1.4 km · 6 min', minutes: 5, number: '31844', mode: 'bus', lineIds: ['51', '66', '164'] },
  { coordinates: [34.8675, 32.0905], id: 'beilinson', name: 'Beilinson Hospital', detail: '2.1 km · 9 min', minutes: 8, number: '31846', mode: 'bus', lineIds: ['51', '66'] },
  { coordinates: [34.8491, 32.0914], id: 'geha', name: 'Geha Junction', detail: '3.8 km · 12 min', minutes: 11, number: '31848', mode: 'bus', lineIds: ['51', '82', '25'] },
  { coordinates: [34.7922, 32.0744], id: 'azrieli', name: 'Azrieli Center', detail: '9.4 km · 30 min', minutes: 21, number: '31850', mode: 'bus', lineIds: ['51', '82', '164'] },
  { coordinates: [34.798, 32.0836], id: 'savidor-rail', name: 'Tel Aviv Savidor Center', detail: 'Tel Aviv', minutes: 0, number: '3700', mode: 'train', lineIds: ['RE1'] },
  { coordinates: [34.7932, 32.0736], id: 'hashalom-rail', name: 'Tel Aviv HaShalom', detail: 'Tel Aviv', minutes: 5, number: '4600', mode: 'train', lineIds: ['RE1'] },
  { coordinates: [34.8487, 32.0911], id: 'geha-light-rail', name: 'Geha Light Rail', detail: 'Bnei Brak', minutes: 0, number: '9120', mode: 'lightRail', lineIds: ['R1'] },
  { coordinates: [34.7895, 32.0791], id: 'shaul-light-rail', name: 'Sha’ul HaMelekh', detail: 'Tel Aviv', minutes: 10, number: '9210', mode: 'lightRail', lineIds: ['R1'] },
];

// Supply a warm public catalog through the same validation and indexing as startup.
export async function loadTestCatalog() {
  const data: RegionCatalog = {
    stations,
    markers: stations.map(({id, name, mode, coordinates}) => ({id, name, stationMode: mode, coordinates})),
    lines: transitApi.listLines('').map(line => ({
      ...line,
      stopIds: stations.filter(stop => stop.lineIds.includes(line.id)).map(stop => stop.id),
    })),
  };
  const read = jest.spyOn(stationCacheStorage, 'read').mockResolvedValue(JSON.stringify({
    version: 1, key: 'mot-israel-gtfs-v3', fetched: Date.now(), data,
  }));
  try {
    await stationCatalog.hydrate();
    expect(stationCatalog.peek()?.byStop.size).toBe(stations.length);
  } finally {
    read.mockRestore();
  }
}
