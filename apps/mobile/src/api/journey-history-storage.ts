import { preserveRecord } from './record-backup';

const key = 'loba-generated-ride-history-v1';
export const journeyHistoryStorage = {
  async preserve(value: string) { preserveRecord(key, value); },
  read: async (): Promise<string | null> => typeof localStorage === 'undefined' ? null : localStorage.getItem(key),
  write: async (value: string) => { localStorage.setItem(key, value); },
};
