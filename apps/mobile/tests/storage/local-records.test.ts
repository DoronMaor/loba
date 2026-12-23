import { createGeneratedJourneySessions } from '../../src/services/journey/journey-sessions';
import { createProfileRepository } from '../../src/features/profile/api/profile';
import { makePin, retainPin, findPin } from '../../src/lib/geo/map-pins';
import { createSavedPlaceStore } from '../../src/services/places/saved-place-store';

function storage(initial: string) {
  let raw = initial;
  return { read: async () => raw, preserve: jest.fn(async (_s: string) => {}), write: jest.fn(async (s: string) => { raw = s; }) };
}
test('history reads valid legacy rows and backs up exact damaged input before migration', async () => {
  const valid = { id:'old', minutes:3, origin:'From', destination:{id:'x',name:'To',detail:''}, stops:[], line:'51' };
  const raw = JSON.stringify([null, valid, {...valid, stops:null}]);
  const disk = storage(raw);
  const repo = createGeneratedJourneySessions(disk);
  expect(await repo.listHistory()).toEqual([valid]);
  const ride = await repo.start('home','direct',{pickupMinutes:0,dropoff:false});
  disk.preserve.mockRejectedValueOnce(new Error('full'));
  await expect(repo.end(ride!.id,'completed')).rejects.toThrow('full');
  expect(disk.write).not.toHaveBeenCalled();
  await repo.end(ride!.id,'completed');
  expect(disk.preserve).toHaveBeenLastCalledWith(raw);
  expect(await createGeneratedJourneySessions(disk).listHistory()).toHaveLength(2);
});
test('profile recovers legacy valid fields, preserves damaged file and rejects unknown schema', async () => {
  const raw = JSON.stringify({ favoriteLines:['51',null],favoriteStations:[],learning:false,walkingPace:null });
  const disk = storage(raw);
  expect((await createProfileRepository(disk).setFavorite('station','s',true)).favoriteLines).toEqual(['51']);
  expect(disk.preserve).toHaveBeenCalledWith(raw);
  const future = storage('{"version":2}');
  await expect(createProfileRepository(future).setLearning(true)).rejects.toThrow();
  expect(future.write).not.toHaveBeenCalled();
  const broken = storage('{');
  await createProfileRepository(broken).setLearning(false);
  expect(broken.preserve).toHaveBeenCalledWith('{');
});
test('temporary pins age out, but an active endpoint and saved shortcut survive churn', async () => {
  const active = makePin([34,32], 'Active')!;
  const release = retainPin(active.id);
  const saved = makePin([35,31], 'Saved')!;
  const store = createSavedPlaceStore([], { read: async () => null, write: async () => {} });
  await store.set('home',saved.id);
  const discarded = makePin([34,32],'Temporary')!;
  for (let n = 0; n < 40; n++) makePin([34,32], 'Temporary');
  expect(findPin(discarded.id)).toBeUndefined();
  expect(findPin(active.id)).toBeDefined();
  expect((await store.get()).home?.id).toBe(saved.id);
  release();
  for (let n = 0; n < 40; n++) makePin([34,32], 'Temporary');
  expect(findPin(active.id)).toBeUndefined();
});
