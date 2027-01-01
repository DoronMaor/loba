import { backendClient } from '@/services/api/backend-client';
import { placesClient } from '@/services/places/places-client';
import { planningClient, type RouteRequest } from '@/services/planning/planning';

let originalUrl: string | undefined;
beforeEach(() => {
  originalUrl = process.env.EXPO_PUBLIC_LOBA_API_URL;
  process.env.EXPO_PUBLIC_LOBA_API_URL = 'http://127.0.0.1:8080/api/v1';
});
afterEach(() => {
  if (originalUrl === undefined) delete process.env.EXPO_PUBLIC_LOBA_API_URL;
  else process.env.EXPO_PUBLIC_LOBA_API_URL = originalUrl;
  jest.restoreAllMocks();
});

const request: RouteRequest = {
  originCoordinates: [34.8, 31.9],
  destinationCoordinates: [34.81, 31.91],
  originId: 'current-location',
  pickupMinutes: 0,
  dropoff: false,
};

test('an empty or failed place search never returns matching local fixtures', async () => {
  jest.spyOn(backendClient, 'searchPlaces').mockResolvedValueOnce([]).mockResolvedValueOnce(null);
  await expect(placesClient.searchPlaces('Weizmann')).resolves.toEqual([]);
  await expect(placesClient.searchPlaces('Weizmann')).rejects.toThrow('Place search unavailable');
});

test('an empty or failed plan never generates a local itinerary', async () => {
  jest.spyOn(backendClient, 'planRoutes')
    .mockResolvedValueOnce({source: 'otp', itineraries: [], plannedAt: new Date().toISOString()})
    .mockResolvedValueOnce(null);
  await expect(planningClient.listPreviewRoutes('sarona', request)).resolves.toMatchObject({routes: []});
  await expect(planningClient.listPreviewRoutes('sarona', request)).rejects.toThrow('Route planning unavailable');
});

test('a returned itinerary does not gain an invented route shape or boarding sequence', async () => {
  const start = '2026-01-01T09:00:00.000Z';
  const end = '2026-01-01T09:10:00.000Z';
  jest.spyOn(backendClient, 'planRoutes').mockResolvedValue({
    source: 'otp', plannedAt: start,
    itineraries: [{id:'it-backend-test', totalSeconds:600, score:1, walkMeters:0, legs:[{
      mode:'bus', routeId:'gtfs-abc', routeShortName:'276', fromStopId:'123', toStopId:'456',
      scheduledStart:start, estimatedStart:start, scheduledEnd:end, estimatedEnd:end, provenance:'schedule',
    }]}],
  });
  const {routes:[route]} = await planningClient.listPreviewRoutes('sarona', request);
  expect(route.geometry).toEqual([]);
  expect(route.legs[0]).toMatchObject({line:'276', gtfsRouteId:'gtfs-abc', fromStopId:'123', toStopId:'456', from:'', to:''});
  expect(route.legs[0]).not.toHaveProperty('boardSequence');
  expect(route.legs[0]).not.toHaveProperty('stops');
});
