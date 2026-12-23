import { planningClient } from '../../src/services/planning/planning';
const request = { originId: 'current-location', originCoordinates: [34.8, 32.1] as [number, number], pickupMinutes: 0, dropoff: false };
test('planning preserves the real endpoint and the exact selected quote', async () => {
  const { trip, routes } = await planningClient.listPreviewRoutes('azrieli', request);
  expect(trip.originPlace).toMatchObject({ id: request.originId, coordinates: request.originCoordinates });
  const selected = routes.find(route => route.recommended)!;
  expect(selected.id).not.toBe('recommended');
  await planningClient.listPreviewRoutes('azrieli', { ...request, pickupMinutes: 25 });
  const quote = await planningClient.getPreviewRoute('azrieli', selected.id, { ...request, pickupMinutes: 10 });
  expect(quote?.route).toEqual(selected);
  expect(await planningClient.getPreviewRoute('work', selected.id, request)).toBeUndefined();
  expect(await planningClient.getPreviewRoute('azrieli', 'it-expired', request)).toBeUndefined();
});
test('invalid endpoint IDs never silently route to a different place', async () => {
  await expect(planningClient.listPreviewRoutes('missing', request)).rejects.toThrow('Unknown place');
  await expect(planningClient.listPreviewRoutes('work', { ...request, originId: 'missing' })).rejects.toThrow('Unknown place');
});
