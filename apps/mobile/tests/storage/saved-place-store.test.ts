import { createSavedPlaceStore } from '@/services/places/saved-place-store';

const library = [
  { id: 'place-one', name: 'Catalog place', detail: 'Synthetic address' },
  { id: 'place-two', name: 'Second place', detail: 'Another synthetic address' },
];

test('saved places begin unset, persist catalog IDs only, and hydrate both shortcuts', async () => {
  let data: string | null = null;
  const storage = {
    read: async () => data,
    write: async (value: string) => { data = value; },
  };
  const store = createSavedPlaceStore(library, storage);
  expect(await store.get()).toEqual({});
  await Promise.all([store.set('home', 'place-one'), store.set('work', 'place-two')]);
  expect(await store.get()).toEqual({ home: library[0], work: library[1] });
  expect(data).toBe('{"home":"place-one","work":"place-two"}');
  expect(await createSavedPlaceStore(library, storage).get()).toEqual({ home: library[0], work: library[1] });
});

test('invalid saved IDs are ignored and a storage failure keeps the local session usable', async () => {
  const store = createSavedPlaceStore(library, {
    read: async () => '{"home":"not-in-catalog","work":"place-two"}',
    write: async () => { throw new Error('Storage unavailable'); },
  });
  expect(await store.get()).toEqual({ work: library[1] });
  expect(await store.set('home', 'not-in-catalog')).toBeUndefined();
  await store.set('home', 'place-one');
  expect(await store.get()).toEqual({ home: library[0], work: library[1] });
});
