import { preserveRecord } from './record-backup';

const key = 'loba-profile-v1';
export const profileStorage = {
  async preserve(value: string) { preserveRecord(key, value); },
  async read() { return typeof localStorage === 'undefined' ? null : localStorage.getItem(key); },
  async write(value: string) { localStorage.setItem(key, value); },
};
