// The Expo Jest preset selects native files; select the browser adapter explicitly here.
jest.mock('../src/api/recoverable-storage', () => jest.requireActual('../src/api/recoverable-storage.ts'));
jest.mock('../src/api/record-backup', () => jest.requireActual('../src/api/record-backup.ts'));

import { journeyHistoryStorage } from '../src/api/journey-history-storage';
import { profileStorage } from '../src/api/profile-storage';

it('retains existing web records, independent keys and protected recovery copies', async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const records = new Map([['loba-generated-ride-history-v1', 'existing rides']]);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => records.get(key) ?? null,
    setItem: (key: string, value: string) => records.set(key, value),
  } });
  try {
    expect(await profileStorage.read()).toBeNull();
    expect(await journeyHistoryStorage.read()).toBe('existing rides');
    await profileStorage.write('first');
    await profileStorage.write('second');
    await profileStorage.preserve('original');
    await profileStorage.preserve('original');
    await expect(profileStorage.preserve('different')).rejects.toThrow('earlier recovery');
    expect(records.get('loba-profile-v1')).toBe('second');
    expect(records.get('loba-profile-v1-recovery')).toBe('original');
    expect(await journeyHistoryStorage.read()).toBe('existing rides');
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});
