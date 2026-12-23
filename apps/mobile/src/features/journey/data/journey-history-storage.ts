import { preserveRecord } from '../../../lib/storage/record-backup';

async function journeyFile() {
  // Expo FileSystem is already bundled and autolinked. Keep loading optional
  // so an older preview with no native module can still use session state.
  const { File, Paths } = await import('expo-file-system');
  return new File(Paths.document, 'loba-generated-ride-history-v1.json');
}

export const journeyHistoryStorage = {
  async preserve(value: string) { await preserveRecord(await journeyFile(), value); },
  async read() {
    const file = await journeyFile();
    return file.exists ? file.text() : null;
  },
  async write(value: string) {
    const file = await journeyFile();
    if (!file.exists) file.create();
    file.write(value);
  },
};
