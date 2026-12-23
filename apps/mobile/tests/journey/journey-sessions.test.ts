import { createGeneratedJourneySessions } from '../../src/services/journey/journey-sessions';

test('end is acknowledged, retryable, idempotent; saved completed rides survive reopening the adapter', async () => {
  let disk: string | null = null;
  const storage = { read: async () => disk, write: jest.fn(async (s: string) => { disk = s; }) };
  const api = createGeneratedJourneySessions(storage);
  const session = await api.start('home', 'recommended', { pickupMinutes: 0, dropoff: false });
  if (!session) throw new Error('missing session');
  expect(session.source).toBe('simulated');
  expect((await api.get(session.id))?.routeId).toBe(session.preview.route.id);
  storage.write.mockRejectedValueOnce(new Error('offline'));
  await expect(api.end(session.id, 'completed')).rejects.toThrow('offline');
  expect(await api.get(session.id)).toBeDefined();
  await Promise.all([api.end(session.id, 'completed'), api.end(session.id, 'completed')]);
  expect(await api.get(session.id)).toBeUndefined();
  const reopened = createGeneratedJourneySessions(storage);
  const cancelled = await reopened.start('home', 'recommended', { pickupMinutes: 0, dropoff: false });
  await reopened.end(cancelled!.id, 'cancelled');
  expect((await reopened.listHistory()).map(x => x.id)).toEqual([session.id]);
});

test('completing a ride does not persist a precise endpoint fix', async () => {
  const storage = { read: async () => null, write: jest.fn(async (_s: string) => {}) };
  const api = createGeneratedJourneySessions(storage);
  const session = await api.start('current-location', 'direct', {
    pickupMinutes: 0, dropoff: false, destinationCoordinates: [35.0123456, 32.0123456],
    originId: 'work', originCoordinates: [35.0234567, 32.0234567],
  });
  expect(session?.preview.trip.destination.coordinates).toBeDefined();
  await api.end(session!.id, 'completed');
  const saved = JSON.parse(storage.write.mock.calls[0][0]).rides[0];
  expect(saved.destination.name).toBe('Current location');
  expect(saved.destination.coordinates).toBeUndefined();
  expect(saved.originPlace.id).toBe('work');
  expect(saved.originPlace.coordinates).toBeUndefined();
});
