import { preserveRecord } from './record-backup.native';

// Load Expo only when a record is used, so older previews still have their session-only fallback.
export function recoverableStorage(key: string) {
  async function openFile() {
    const { File, Paths } = await import('expo-file-system');
    return new File(Paths.document, key + '.json');
  }
  return {
    async preserve(value: string) { await preserveRecord(await openFile(), value); },
    async read() {
      const file = await openFile();
      return file.exists ? file.text() : null;
    },
    async write(value: string) {
      const file = await openFile();
      if (!file.exists) file.create();
      file.write(value);
    },
  };
}
