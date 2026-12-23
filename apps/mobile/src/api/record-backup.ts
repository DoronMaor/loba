import type { File as ExpoFile } from 'expo-file-system';

export async function preserveRecord(original: ExpoFile, value: string) {
  const { File } = await import('expo-file-system');
  const backup = new File(original.parentDirectory, original.name + '.recovery');
  if (backup.exists && await backup.text() === value) return;
  if (backup.exists) throw new Error('An earlier recovery copy already exists.');
  backup.create();
  backup.write(value);
  if (await backup.text() !== value) throw new Error('Could not verify recovery copy.');
}
