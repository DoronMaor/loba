import type { File as ExpoFile } from 'expo-file-system';

type BackupFile = Pick<ExpoFile, 'exists' | 'text' | 'create' | 'write'>;
type BackupFileFactory = (name: string) => BackupFile | Promise<BackupFile>;

export async function preserveRecord(original: ExpoFile, value: string, createBackup?: BackupFileFactory) {
  const backup = createBackup
    ? await createBackup(original.name + '.recovery')
    : await (async () => {
      const { File } = await import('expo-file-system');
      return new File(original.parentDirectory, original.name + '.recovery');
    })();
  if (backup.exists && await backup.text() === value) return;
  if (backup.exists) throw new Error('An earlier recovery copy already exists.');
  backup.create();
  backup.write(value);
  if (await backup.text() !== value) throw new Error('Could not verify recovery copy.');
}
