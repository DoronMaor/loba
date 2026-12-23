import {createProfileRepository} from '../../src/features/profile/api/profile';

test('favorite line and station changes survive reopening, and updates are idempotent', async () => {
  let value: string | null = null;
  const storage = {read: async () => value, write: async (s: string) => { value = s; }};
  const api = createProfileRepository(storage);
  expect(await api.getProfile()).toEqual({learning:false, walkingPace:null, favoriteStations:[], favoriteLines:[]});
  await Promise.all([api.setFavorite('line', '51', true), api.setFavorite('station', 's2', true)]);
  await api.setFavorite('line', '51', true);
  const reopened = createProfileRepository(storage);
  expect(await reopened.getProfile()).toMatchObject({favoriteLines:['51'], favoriteStations:['s2']});
  await reopened.setFavorite('line','51',false);
  expect(await api.getProfile()).toMatchObject({favoriteLines:[],favoriteStations:['s2']});
});
test('failed privacy opt-in never changes confirmed consent or creates a learned pace', async () => {
  let value: string | null = null;
  const storage = {read: async () => value, write: jest.fn(async (s:string) => {value=s;})};
  const api = createProfileRepository(storage);
  storage.write.mockRejectedValueOnce(new Error('disk full'));
  await expect(api.setLearning(true)).rejects.toThrow('disk full');
  expect(await api.getProfile()).toMatchObject({learning:false,walkingPace:null});
  await api.setLearning(true);
  expect(await createProfileRepository(storage).getProfile()).toMatchObject({learning:true,walkingPace:null});
});
