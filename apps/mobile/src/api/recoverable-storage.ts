import { preserveRecord } from './record-backup';

export function recoverableStorage(key: string) {
  return {
    async preserve(value: string) { preserveRecord(key, value); },
    async read() { return typeof localStorage === 'undefined' ? null : localStorage.getItem(key); },
    async write(value: string) { localStorage.setItem(key, value); },
  };
}
